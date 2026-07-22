"""
Agent 2 — LancamentoClassifier

Three-tier classification pipeline (in priority order):

  Tier 1 — RuleEngine (deterministic, no API cost)
    Fixed keyword rules per tenant. Highest priority.
    Confidence = 100%. No human review needed.

  Tier 2 — HistoryMatcher (no API cost)
    Matches against the last 12 months of approved classifications
    for the same tenant + cnpj. Uses description similarity.
    confidence >= 90%  → auto-approve
    75% <= conf < 90% → flag for human review

  Tier 3 — SemanticClassifier (Claude API)
    Uses Claude's native knowledge of:
      • Plano de Contas brasileiro (NBC TG, CFC)
      • Regimes tributários: Simples Nacional, Lucro Presumido, Lucro Real
      • Padrões de transações bancárias brasileiras (PIX, TED, DOC, boleto)
      • Fornecedores comuns e seu CNAE (Vivo/Claro/TIM = Telecom, etc.)
      • Obrigações fiscais (DAS, DARF, FGTS, INSS, ISS, ICMS)
      • Folha de pagamento e pró-labore

    Prompt caching is used on the system prompt (~2000 tokens) to reduce
    cost by ~90% on subsequent calls within the same 5-minute window.

    confidence >= 90% → auto-approve (no human review)
    conf < 90%        → published to review_queue for human validation
"""

import json
import re
import uuid
import asyncio
from datetime import date, timedelta
from decimal import Decimal
from difflib import SequenceMatcher
from typing import Any

import anthropic
import structlog
from sqlalchemy import select, func, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.base_agent import BaseAgent, AgentError
from app.config import settings
from app.models.transaction import Transaction
from app.models.classification import Classification, ClassificationMethod

logger = structlog.get_logger()

_MODEL = "claude-sonnet-4-6"
_BATCH_SIZE = 100
_MAX_PARALLEL = 10  # Max concurrent Claude API calls per tenant

# ─── Tier 1: Rule Engine ───────────────────────────────────────────────────────
# Format: (pattern_regex, category, subcategory)
# These run BEFORE any AI model. Add tenant-specific rules via DB in the future.

_DEFAULT_RULES: list[tuple[str, str, str | None]] = [
    # Folha de pagamento
    (r"\b(salari[oa]|salario|folha\s*de\s*pagamento|pagamento\s*func|holerite)\b", "Folha de Pagamento", "Salários"),
    (r"\bpro.?labore\b", "Folha de Pagamento", "Pró-labore"),
    (r"\b(13[°º]\s*salario|decimo\s*terceiro)\b", "Folha de Pagamento", "13º Salário"),
    (r"\bfgts\b", "Encargos Trabalhistas", "FGTS"),
    (r"\binss\b", "Encargos Trabalhistas", "INSS"),

    # Impostos e taxas
    (r"\b(das|simples\s*nacional)\b", "Impostos e Taxas", "DAS Simples Nacional"),
    (r"\bdarf\b", "Impostos e Taxas", "DARF"),
    (r"\biss\b", "Impostos e Taxas", "ISS"),
    (r"\bicms\b", "Impostos e Taxas", "ICMS"),
    (r"\bpis\b|\bcofins\b", "Impostos e Taxas", "PIS/COFINS"),
    (r"\birpj\b|\bcsll\b", "Impostos e Taxas", "IRPJ/CSLL"),

    # Despesas fixas
    (r"\b(aluguel|locacao\s*imovel|loc\.\s*imovel)\b", "Despesas Fixas", "Aluguel"),
    (r"\b(energia\s*eletrica|celpe|cemig|copel|coelba|enel|light|eletropaulo)\b", "Despesas Fixas", "Energia Elétrica"),
    (r"\b(agua\s*e\s*esgoto|sabesp|copasa|sanepar|compesa|cagece)\b", "Despesas Fixas", "Água e Esgoto"),
    (r"\b(internet|fibra|banda\s*larga)\b", "Despesas Fixas", "Internet"),
    (r"\b(vivo|tim\b|claro\b|oi\b|net\b|nextel)\b", "Despesas Administrativas", "Telefonia"),

    # Financiamentos
    (r"\b(parcela|prestacao|financiamento|leasing)\b", "Financiamentos e Empréstimos", "Parcela"),
    (r"\b(emprestimo|credito\s*consignado)\b", "Financiamentos e Empréstimos", "Empréstimo"),

    # Fornecedores e compras
    (r"\b(nota\s*fiscal|nf\s*\d+|nfe)\b", "Compras / Fornecedores", "Nota Fiscal"),
    (r"\b(material\s*de\s*limpeza|higiene)\b", "Despesas Operacionais", "Material de Limpeza"),
    (r"\b(combustivel|gasolina|etanol|diesel|posto)\b", "Despesas Operacionais", "Combustível"),
    (r"\b(material\s*de\s*escritorio|papelaria)\b", "Despesas Administrativas", "Material de Escritório"),

    # Receitas
    (r"\b(pix\s*recebido|ted\s*recebido|doc\s*recebido|deposito\s*recebido)\b", "Receita de Serviços", None),
    (r"\b(venda|faturamento|recebimento\s*nf)\b", "Receita de Vendas", None),

    # Taxas bancárias
    (r"\b(tarifa|taxa\s*bancaria|manutencao\s*conta|tac)\b", "Tarifas Bancárias", None),
    (r"\b(iof)\b", "Impostos e Taxas", "IOF"),
]

_COMPILED_RULES = [
    (re.compile(pat, re.IGNORECASE | re.UNICODE), cat, sub)
    for pat, cat, sub in _DEFAULT_RULES
]


# ─── System Prompt for Claude (cached) ────────────────────────────────────────
# This long prompt is sent once and cached for 5 minutes by Anthropic's API.
# All subsequent calls in a batch share the cached prompt, reducing cost ~90%.

_SYSTEM_PROMPT = """
Você é um contador brasileiro especializado em classificação de lançamentos contábeis.

CONTEXTO:
Você irá classificar transações bancárias de pequenas e médias empresas (PMEs) brasileiras.
As empresas podem ser do Simples Nacional, Lucro Presumido ou Lucro Real.

PLANO DE CONTAS SIMPLIFICADO (use estas categorias):
RECEITAS:
  - Receita de Serviços Prestados
  - Receita de Vendas de Mercadorias
  - Receita de Aluguéis
  - Outras Receitas Operacionais
  - Receitas Financeiras (juros, rendimentos)

CUSTO DAS MERCADORIAS/SERVIÇOS:
  - Custo de Mercadorias Vendidas (CMV)
  - Custo dos Serviços Prestados (CSP)
  - Matéria-Prima e Insumos

DESPESAS OPERACIONAIS:
  - Folha de Pagamento (salários + encargos)
  - Pró-labore
  - FGTS / INSS / Encargos Trabalhistas
  - Aluguel e Locações
  - Energia Elétrica / Água / Gás
  - Telefonia e Internet
  - Material de Escritório
  - Combustível e Transporte
  - Marketing e Publicidade
  - Despesas com Vendas
  - Manutenção e Reparos
  - Seguros
  - Serviços de Terceiros / Subcontratados

IMPOSTOS E TAXAS:
  - DAS (Simples Nacional)
  - DARF (IRPJ, CSLL, PIS, COFINS)
  - ISS Municipal
  - ICMS Estadual
  - IOF
  - IPTU / IPVA

FINANCEIRO:
  - Tarifas Bancárias
  - Juros e Encargos (de empréstimos)
  - Amortização de Empréstimos / Financiamentos
  - Aplicações Financeiras (saída = investimento)
  - Resgates de Aplicações (entrada = resgate)

TRANSFERÊNCIAS (não são receita nem despesa):
  - Transferência entre Contas Próprias
  - Aporte de Capital dos Sócios
  - Distribuição de Lucros (pró-labore já classificado separado)

PADRÕES DE TRANSAÇÕES BANCÁRIAS BRASILEIRAS:
  - "PIX RECEBIDO [CPF/CNPJ]" → provavelmente Receita
  - "PIX ENVIADO / PIX PAGO" → provavelmente Despesa (checar descrição)
  - "TED/DOC RECEBIDO" → Receita ou Transferência
  - "BOLETO" → Despesa (fornecedor, imposto, conta)
  - "SALARIO / FOLHA" → Folha de Pagamento
  - "DAS" → Simples Nacional
  - "DARF [código]" → Imposto Federal específico
    Códigos comuns: 2089=IRPJ, 2372=CSLL, 5856=PIS, 2172=COFINS
  - Transferências com mesmo CNPJ remetente e destinatário → Transferência entre Contas
  - Valores redondos (1000, 2000, 5000) de/para sócios → possível Pró-labore ou Distribuição

INSTRUÇÕES DE RESPOSTA:
Retorne APENAS um JSON válido com esta estrutura exata:
{
  "category": "categoria conforme Plano de Contas acima",
  "subcategory": "subcategoria opcional ou null",
  "confidence": 85,
  "reasoning": "explicação curta em 1-2 frases"
}

- confidence: 0-100. Use >= 90 apenas quando tiver certeza absoluta.
- Seja conservador: dúvida = confidence menor.
- NÃO inclua nada além do JSON.
""".strip()


class LancamentoClassifier(BaseAgent):
    name = "lancamento_classifier"

    async def _execute(
        self,
        tenant_id: uuid.UUID,
        cnpj_cliente: str | None,
        input_data: dict[str, Any],
    ) -> dict[str, Any]:
        """
        input_data keys:
          month_ref: str  (YYYY-MM)
          cnpj_cliente: str
        """
        month_ref: str = input_data["month_ref"]
        cnpj = cnpj_cliente or input_data.get("cnpj_cliente", "")

        # Fetch unclassified transactions for this month/client
        result = await self.db.execute(
            select(Transaction)
            .outerjoin(Classification, Transaction.id == Classification.transaction_id)
            .where(
                Transaction.tenant_id == tenant_id,
                Transaction.cnpj_cliente == cnpj,
                Transaction.month_ref == month_ref,
                Classification.id.is_(None),  # not yet classified
            )
            .order_by(Transaction.date)
        )
        transactions = result.scalars().all()

        if not transactions:
            return {
                "action": "no_transactions_to_classify",
                "summary": "Nenhuma transação pendente de classificação",
                "metadata": {"month_ref": month_ref, "cnpj": cnpj},
            }

        # Load 12-month history for HistoryMatcher
        history = await self._load_history(tenant_id, cnpj, month_ref)

        # Process in batches
        total_rule = total_history = total_semantic = total_review = 0
        tokens_used = 0
        batches = [
            transactions[i: i + _BATCH_SIZE]
            for i in range(0, len(transactions), _BATCH_SIZE)
        ]

        for batch in batches:
            rule_hits, history_hits, semantic_pending = [], [], []

            for txn in batch:
                # Tier 1: Rule engine
                cat, sub, conf = self._apply_rules(txn.description)
                if cat:
                    rule_hits.append((txn, cat, sub, float(conf)))
                    continue

                # Tier 2: History matcher
                cat, sub, conf = self._match_history(txn.description, history)
                if cat and conf >= 75.0:
                    history_hits.append((txn, cat, sub, conf))
                    continue

                # Tier 3: Claude semantic
                semantic_pending.append(txn)

            # Persist rule + history results
            for txn, cat, sub, conf in rule_hits:
                await self._save_classification(
                    tenant_id, txn, cat, sub, conf,
                    ClassificationMethod.RULE, None
                )
                total_rule += 1

            for txn, cat, sub, conf in history_hits:
                await self._save_classification(
                    tenant_id, txn, cat, sub, conf,
                    ClassificationMethod.HISTORY, None,
                    needs_review=(conf < 90.0)
                )
                total_history += 1

            # Semantic: process up to _MAX_PARALLEL concurrently
            if semantic_pending:
                sem_results, toks = await self._classify_semantic_batch(semantic_pending)
                for txn, cat, sub, conf, reasoning in sem_results:
                    await self._save_classification(
                        tenant_id, txn, cat, sub, conf,
                        ClassificationMethod.SEMANTIC, reasoning,
                        needs_review=(conf < 90.0)
                    )
                    if conf < 90.0:
                        total_review += 1
                total_semantic += len(semantic_pending)
                tokens_used += toks

        auto_pct = round(
            (total_rule + total_history + (total_semantic - total_review))
            / max(len(transactions), 1)
            * 100,
            1,
        )

        return {
            "action": "transactions_classified",
            "summary": (
                f"{len(transactions)} lançamentos classificados — "
                f"regras: {total_rule}, histórico: {total_history}, "
                f"IA: {total_semantic} ({total_review} para revisão)"
            ),
            "tokens_used": tokens_used,
            "confidence": auto_pct,
            "metadata": {
                "total": len(transactions),
                "by_rule": total_rule,
                "by_history": total_history,
                "by_semantic": total_semantic,
                "review_queue": total_review,
                "auto_approved_pct": auto_pct,
            },
        }

    # ─── Tier 1: Rule Engine ──────────────────────────────────────────────────

    def _apply_rules(self, description: str) -> tuple[str | None, str | None, float]:
        for pattern, category, subcategory in _COMPILED_RULES:
            if pattern.search(description):
                return category, subcategory, 100.0
        return None, None, 0.0

    # ─── Tier 2: History Matcher ──────────────────────────────────────────────

    async def _load_history(
        self, tenant_id: uuid.UUID, cnpj: str, current_month: str
    ) -> list[dict]:
        year, month = map(int, current_month.split("-"))
        cutoff = date(year, month, 1) - timedelta(days=365)
        cutoff_str = cutoff.strftime("%Y-%m")

        result = await self.db.execute(
            select(Transaction.description, Classification.category, Classification.subcategory)
            .join(Classification, Transaction.id == Classification.transaction_id)
            .where(
                Transaction.tenant_id == tenant_id,
                Transaction.cnpj_cliente == cnpj,
                Transaction.month_ref >= cutoff_str,
                Classification.is_approved == True,
            )
            .limit(5000)
        )
        return [
            {"description": r.description, "category": r.category, "subcategory": r.subcategory}
            for r in result.all()
        ]

    def _match_history(
        self, description: str, history: list[dict]
    ) -> tuple[str | None, str | None, float]:
        best_ratio = 0.0
        best: dict | None = None
        desc_norm = description.lower().strip()

        for entry in history:
            ratio = SequenceMatcher(None, desc_norm, entry["description"].lower()).ratio()
            if ratio > best_ratio:
                best_ratio = ratio
                best = entry

        if best and best_ratio >= 0.75:
            confidence = round(best_ratio * 100, 1)
            return best["category"], best.get("subcategory"), confidence
        return None, None, 0.0

    # ─── Tier 3: Claude Semantic (with prompt caching) ────────────────────────

    async def _classify_semantic_batch(
        self, transactions: list[Transaction]
    ) -> tuple[list[tuple], int]:
        """
        Processes transactions in parallel (up to _MAX_PARALLEL concurrent calls).
        The system prompt is sent with cache_control="ephemeral" so Anthropic
        caches it for 5 minutes — subsequent calls in the batch get a cache hit,
        reducing input token cost by ~90%.
        """
        client = anthropic.AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY)
        semaphore = asyncio.Semaphore(_MAX_PARALLEL)
        total_tokens = 0

        async def classify_one(txn: Transaction) -> tuple:
            async with semaphore:
                return await self._call_claude(client, txn)

        tasks = [classify_one(txn) for txn in transactions]
        results_raw = await asyncio.gather(*tasks, return_exceptions=True)

        results = []
        for txn, raw in zip(transactions, results_raw):
            if isinstance(raw, Exception):
                logger.warning("semantic_classify_error", error=str(raw), txn_id=str(txn.id))
                # Fallback: mark as uncategorized with low confidence
                results.append((txn, "A Classificar", None, 0.0, f"Erro: {raw}"))
            else:
                cat, sub, conf, reasoning, tokens = raw
                total_tokens += tokens
                results.append((txn, cat, sub, conf, reasoning))

        return results, total_tokens

    async def _call_claude(
        self, client: anthropic.AsyncAnthropic, txn: Transaction
    ) -> tuple[str, str | None, float, str, int]:
        """Single Claude API call with prompt caching on system prompt."""
        amount_str = f"R$ {abs(float(txn.amount)):,.2f}"
        direction = "CRÉDITO (entrada)" if txn.amount > 0 else "DÉBITO (saída)"

        user_content = (
            f"Classifique este lançamento bancário:\n"
            f"Descrição: {txn.description}\n"
            f"Valor: {amount_str} ({direction})\n"
            f"Data: {txn.date.strftime('%d/%m/%Y')}"
        )

        response = await client.messages.create(
            model=_MODEL,
            max_tokens=256,
            system=[
                {
                    "type": "text",
                    "text": _SYSTEM_PROMPT,
                    "cache_control": {"type": "ephemeral"},  # prompt caching
                }
            ],
            messages=[{"role": "user", "content": user_content}],
        )

        raw = response.content[0].text.strip()
        tokens = response.usage.input_tokens + response.usage.output_tokens

        # Extract JSON (sometimes Claude wraps in markdown)
        if "```" in raw:
            raw = raw.split("```")[1].lstrip("json").strip()

        try:
            data = json.loads(raw)
            return (
                data.get("category", "A Classificar"),
                data.get("subcategory"),
                float(data.get("confidence", 50)),
                data.get("reasoning", ""),
                tokens,
            )
        except (json.JSONDecodeError, KeyError, TypeError) as e:
            logger.warning("claude_json_parse_error", raw=raw[:200], error=str(e))
            return "A Classificar", None, 30.0, f"JSON inválido: {raw[:100]}", tokens

    # ─── Persist ──────────────────────────────────────────────────────────────

    async def _save_classification(
        self,
        tenant_id: uuid.UUID,
        txn: Transaction,
        category: str,
        subcategory: str | None,
        confidence: float,
        method: str,
        reasoning: str | None,
        needs_review: bool = False,
    ) -> None:
        clf = Classification(
            transaction_id=txn.id,
            tenant_id=tenant_id,
            category=category,
            subcategory=subcategory,
            confidence=Decimal(str(round(confidence, 2))),
            method=method,
            agent_reasoning=reasoning,
            # Auto-approve if confidence >= 90% OR method is rule-based
            is_approved=(confidence >= 90.0 or method == ClassificationMethod.RULE),
        )
        self.db.add(clf)
        try:
            await self.db.flush()
        except Exception:
            await self.db.rollback()
            raise

    async def _flush_batch(self) -> None:
        await self.db.commit()
