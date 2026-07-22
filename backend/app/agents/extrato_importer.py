"""
Agent 1 — ExtratoImporter

Pipeline:
  1. FileTypeClassifier  → detects OFX / PDF / XLS
  2. OFXParser           → reads native OFX fields (BANKID, STMTTRN, etc.)
  3. PDFParser           → pdfplumber text extraction
     └─ PDFOCRFallback   → Claude Vision if text extraction fails (scanned PDFs)
  4. XLSParser           → openpyxl column mapping
  5. DataNormalizer      → standardizes dates, amounts, strips duplicates
  6. StorageWriter       → persists to transactions table
  7. AuditLogger         → records in audit_trail

Claude Vision is used ONLY for scanned PDFs where pdfplumber returns < 10 characters.
This keeps costs low: most modern bank PDFs are text-selectable.
"""

import io
import re
import uuid
import base64
import hashlib
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any

import anthropic
import pdfplumber
import structlog
from ofxparse import OfxParser
from openpyxl import load_workbook
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.base_agent import BaseAgent, AgentError
from app.config import settings
from app.models.transaction import Transaction

logger = structlog.get_logger()

# Claude model for Vision (PDF OCR fallback)
_MODEL = "claude-sonnet-4-6"


class ExtratoImporter(BaseAgent):
    name = "extrato_importer"

    async def _execute(
        self,
        tenant_id: uuid.UUID,
        cnpj_cliente: str | None,
        input_data: dict[str, Any],
    ) -> dict[str, Any]:
        """
        input_data keys:
          file_bytes: bytes (base64-encoded in job queue)
          filename: str
          month_ref: str  (YYYY-MM)
          storage_key: str (already uploaded to S3)
        """
        file_bytes: bytes = input_data["file_bytes"]
        filename: str = input_data["filename"]
        month_ref: str = input_data["month_ref"]
        storage_key: str = input_data.get("storage_key", filename)

        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

        # --- Parse ---
        if ext == "ofx":
            raw_transactions = self._parse_ofx(file_bytes, filename)
        elif ext == "pdf":
            raw_transactions = await self._parse_pdf(file_bytes, filename, cnpj_cliente)
        elif ext in ("xls", "xlsx"):
            raw_transactions = self._parse_xls(file_bytes, filename)
        else:
            raise AgentError(self.name, f"Formato não suportado: .{ext}", retryable=False)

        if not raw_transactions:
            raise AgentError(self.name, "Nenhuma transação encontrada no arquivo", retryable=False)

        # --- Normalize & deduplicate ---
        normalized = self._normalize(raw_transactions, month_ref)
        inserted, duplicates = await self._save_transactions(
            tenant_id, cnpj_cliente or "", month_ref, storage_key, normalized
        )

        return {
            "action": "transactions_imported",
            "summary": f"{inserted} transações importadas, {duplicates} duplicatas ignoradas",
            "metadata": {
                "filename": filename,
                "total_parsed": len(raw_transactions),
                "inserted": inserted,
                "duplicates": duplicates,
                "month_ref": month_ref,
            },
        }

    # ─── Parsers ──────────────────────────────────────────────────────────────

    def _parse_ofx(self, content: bytes, filename: str) -> list[dict]:
        try:
            ofx = OfxParser.parse(io.BytesIO(content))
        except Exception as e:
            raise AgentError(self.name, f"OFX parse error: {e}")

        rows = []
        account = ofx.account
        for txn in account.statement.transactions:
            rows.append({
                "date": txn.date.date() if hasattr(txn.date, "date") else txn.date,
                "amount": Decimal(str(txn.amount)),
                "description": (txn.memo or txn.payee or "").strip(),
                "fit_id": txn.id,
                "transaction_type": txn.type.upper() if txn.type else None,
                "bank_id": getattr(account, "routing_number", None),
                "account_id": getattr(account, "account_id", None),
                "source_type": "ofx",
            })
        return rows

    async def _parse_pdf(
        self, content: bytes, filename: str, cnpj_cliente: str | None
    ) -> list[dict]:
        text = ""
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            for page in pdf.pages:
                text += page.extract_text() or ""

        if len(text.strip()) >= 50:
            return self._parse_pdf_text(text)

        # Scanned PDF — fall back to Claude Vision
        logger.info("pdf_ocr_fallback", filename=filename, reason="text_too_short")
        return await self._parse_pdf_with_claude_vision(content, cnpj_cliente)

    def _parse_pdf_text(self, text: str) -> list[dict]:
        """
        Heuristic parser for text-selectable PDF bank statements.
        Pattern: date + description + amount on the same or adjacent lines.
        Works for Bradesco, Itaú, Santander, Nubank standard exports.
        """
        rows = []
        # Flexible date pattern: DD/MM/YYYY or DD/MM/YY
        date_re = re.compile(
            r"(\d{2}/\d{2}/(?:\d{4}|\d{2}))\s+(.+?)\s+([-+]?\d{1,3}(?:\.\d{3})*,\d{2})"
        )
        for line in text.splitlines():
            m = date_re.search(line)
            if not m:
                continue
            raw_date, desc, raw_amount = m.groups()
            try:
                txn_date = datetime.strptime(raw_date, "%d/%m/%Y").date()
            except ValueError:
                try:
                    txn_date = datetime.strptime(raw_date, "%d/%m/%y").date()
                except ValueError:
                    continue

            amount_str = raw_amount.replace(".", "").replace(",", ".")
            try:
                amount = Decimal(amount_str)
            except InvalidOperation:
                continue

            rows.append({
                "date": txn_date,
                "amount": amount,
                "description": desc.strip(),
                "source_type": "pdf",
                "fit_id": None,
                "transaction_type": "CREDIT" if amount > 0 else "DEBIT",
                "bank_id": None,
                "account_id": None,
            })
        return rows

    async def _parse_pdf_with_claude_vision(
        self, content: bytes, cnpj_cliente: str | None
    ) -> list[dict]:
        """
        Uses Claude's vision capability to extract transactions from a scanned
        bank statement PDF. The model identifies the layout, maps columns,
        and returns structured JSON.
        """
        client = anthropic.AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)

        # Convert first 5 pages to base64 for Claude
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            pages_b64 = []
            for page in pdf.pages[:5]:
                img = page.to_image(resolution=150)
                buf = io.BytesIO()
                img.save(buf, format="PNG")
                pages_b64.append(base64.standard_b64encode(buf.getvalue()).decode())

        image_blocks = [
            {
                "type": "image",
                "source": {"type": "base64", "media_type": "image/png", "data": b64},
            }
            for b64 in pages_b64
        ]

        prompt = (
            "Você está analisando um extrato bancário brasileiro digitalizado. "
            "Extraia TODAS as transações e retorne um JSON válido com esta estrutura:\n"
            '{"transactions": [{"date": "DD/MM/YYYY", "description": "...", "amount": 0.00, "type": "CREDIT|DEBIT"}]}\n\n'
            "Regras:\n"
            "- amount sempre em reais, positivo para crédito, negativo para débito\n"
            "- description: exatamente como aparece no extrato\n"
            "- Ignore cabeçalhos, totais e linhas de saldo\n"
            "- Retorne APENAS o JSON, sem explicações"
        )

        response = await client.messages.create(
            model=_MODEL,
            max_tokens=4096,
            messages=[
                {
                    "role": "user",
                    "content": image_blocks + [{"type": "text", "text": prompt}],
                }
            ],
        )

        raw = response.content[0].text.strip()
        # Extract JSON block if wrapped in markdown
        if "```" in raw:
            raw = raw.split("```")[1].lstrip("json").strip()

        import json
        try:
            data = json.loads(raw)
        except Exception as e:
            raise AgentError(self.name, f"Claude Vision retornou JSON inválido: {e}")

        rows = []
        for txn in data.get("transactions", []):
            try:
                txn_date = datetime.strptime(txn["date"], "%d/%m/%Y").date()
            except ValueError:
                continue
            rows.append({
                "date": txn_date,
                "amount": Decimal(str(txn["amount"])),
                "description": txn["description"],
                "transaction_type": txn.get("type", "DEBIT" if txn["amount"] < 0 else "CREDIT"),
                "source_type": "pdf_ocr",
                "fit_id": None,
                "bank_id": None,
                "account_id": None,
            })
        return rows

    def _parse_xls(self, content: bytes, filename: str) -> list[dict]:
        wb = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        ws = wb.active

        rows = []
        header_row = None
        col_map: dict[str, int] = {}

        TARGET_COLS = {
            "data": ["data", "date", "dt", "data lancamento"],
            "descricao": ["descricao", "historico", "memo", "description", "complemento"],
            "valor": ["valor", "amount", "vlr", "value", "debito/credito"],
        }

        for i, row in enumerate(ws.iter_rows(values_only=True)):
            if header_row is None:
                # Detect header row
                cells = [str(c or "").lower().strip() for c in row]
                matched = 0
                for target, aliases in TARGET_COLS.items():
                    for j, cell in enumerate(cells):
                        if any(alias in cell for alias in aliases):
                            col_map[target] = j
                            matched += 1
                            break
                if matched >= 2:
                    header_row = i
                continue

            if not any(row):
                continue

            try:
                raw_date = row[col_map.get("data", 0)]
                raw_desc = row[col_map.get("descricao", 1)]
                raw_val = row[col_map.get("valor", 2)]

                if isinstance(raw_date, datetime):
                    txn_date = raw_date.date()
                elif isinstance(raw_date, date):
                    txn_date = raw_date
                else:
                    txn_date = datetime.strptime(str(raw_date), "%d/%m/%Y").date()

                amount_str = str(raw_val or "0").replace("R$", "").replace(".", "").replace(",", ".").strip()
                amount = Decimal(amount_str)

                rows.append({
                    "date": txn_date,
                    "amount": amount,
                    "description": str(raw_desc or "").strip(),
                    "source_type": "xls",
                    "transaction_type": "CREDIT" if amount > 0 else "DEBIT",
                    "fit_id": None,
                    "bank_id": None,
                    "account_id": None,
                })
            except (ValueError, InvalidOperation, TypeError):
                continue

        return rows

    # ─── Normalize & Persist ──────────────────────────────────────────────────

    def _normalize(self, rows: list[dict], month_ref: str) -> list[dict]:
        seen: set[str] = set()
        normalized = []
        for row in rows:
            # Stable dedup key: date + amount + first 40 chars of description
            key = hashlib.md5(
                f"{row['date']}{row['amount']}{row['description'][:40]}".encode()
            ).hexdigest()
            row["_dedup_key"] = key
            row["_is_dup"] = key in seen
            seen.add(key)

            # Ensure month_ref consistency
            if hasattr(row["date"], "strftime"):
                row["month_ref"] = row["date"].strftime("%Y-%m")
            else:
                row["month_ref"] = month_ref

            normalized.append(row)
        return normalized

    async def _save_transactions(
        self,
        tenant_id: uuid.UUID,
        cnpj_cliente: str,
        month_ref: str,
        source_file: str,
        rows: list[dict],
    ) -> tuple[int, int]:
        # Fetch existing fit_ids to avoid DB-level duplicates
        existing_ids: set[str] = set()
        result = await self.db.execute(
            select(Transaction.fit_id).where(
                Transaction.tenant_id == tenant_id,
                Transaction.cnpj_cliente == cnpj_cliente,
                Transaction.month_ref == month_ref,
                Transaction.fit_id.isnot(None),
            )
        )
        existing_ids = {r for r in result.scalars().all()}

        inserted = 0
        duplicates = 0

        for row in rows:
            if row["_is_dup"]:
                duplicates += 1
                continue
            if row.get("fit_id") and row["fit_id"] in existing_ids:
                duplicates += 1
                continue

            txn = Transaction(
                tenant_id=tenant_id,
                cnpj_cliente=cnpj_cliente,
                date=row["date"],
                amount=row["amount"],
                description=row["description"],
                bank_id=row.get("bank_id"),
                account_id=row.get("account_id"),
                fit_id=row.get("fit_id"),
                transaction_type=row.get("transaction_type"),
                source_file=source_file,
                source_type=row.get("source_type"),
                month_ref=row["month_ref"],
                is_duplicate=False,
            )
            self.db.add(txn)
            inserted += 1

        await self.db.commit()
        return inserted, duplicates
