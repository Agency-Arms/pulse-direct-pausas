/**
 * Regra de distribuição (função pura, sem rede nem banco):
 * conversa mais antiga da fila → atendente ONLINE daquela equipe com MAIS vagas NAQUELA equipe
 * (menos conversas abertas dela). Empate → menos abertas no total → quem recebeu há mais tempo.
 * Dois tetos valem juntos:
 * - teto GERAL: conversas abertas do atendente somando todas as equipes (padrão 15);
 * - teto da EQUIPE: só as conversas daquela equipe (sem teto próprio, vale o geral).
 *
 * entrada: { fila: [{id, equipeId, criadaEm}], atendentes: [{userId, nome, online, equipes: Set}],
 *            carga: Map(chaveCarga(userId, equipeId)→n), cargaTotal?: Map(userId→n) (piso do total),
 *            ultimaEntrega: Map(userId→ms), equipesGerenciadas: Set,
 *            tetoGeral, teto: número ou (equipeId)→número, maxPorAtendente, maxTotal, bloqueado?(conversaId, userId) }
 * saída: { decisoes: [{conversaId, equipeId, userId, cargaAntes, totalAntes}], semVaga: Map(equipeId→n) }
 */
export const chaveCarga = (userId, equipeId) => `${userId}|${equipeId ?? ''}`;

export function alocar(e) {
  const carga = new Map(e.carga);
  const tetoDe = typeof e.teto === 'function' ? e.teto : () => e.teto;
  const tetoGeral = e.tetoGeral ?? Number.POSITIVE_INFINITY;
  const total = new Map();
  for (const [chave, n] of carga) {
    const u = chave.slice(0, chave.lastIndexOf('|'));
    total.set(u, (total.get(u) ?? 0) + n);
  }
  for (const [u, n] of e.cargaTotal ?? []) if (n > (total.get(u) ?? 0)) total.set(u, n);
  const recebidas = new Map();
  const decisoes = [];
  const semVaga = new Map();

  const fila = e.fila
    .filter((c) => e.equipesGerenciadas.has(c.equipeId))
    .sort((a, b) => a.criadaEm - b.criadaEm || a.id.localeCompare(b.id));

  for (const item of fila) {
    if (decisoes.length >= e.maxTotal) break;
    const teto = tetoDe(item.equipeId);
    const naEquipe = (u) => carga.get(chaveCarga(u, item.equipeId)) ?? 0;
    let escolhido = null;
    for (const a of e.atendentes) {
      if (!a.online || !a.equipes.has(item.equipeId)) continue;
      if ((total.get(a.userId) ?? 0) >= tetoGeral) continue;
      if (naEquipe(a.userId) >= teto) continue;
      if ((recebidas.get(a.userId) ?? 0) >= e.maxPorAtendente) continue;
      if (e.bloqueado?.(item.id, a.userId)) continue;
      if (!escolhido || melhor(a, escolhido, naEquipe, total, e.ultimaEntrega)) escolhido = a;
    }
    if (!escolhido) {
      semVaga.set(item.equipeId, (semVaga.get(item.equipeId) ?? 0) + 1);
      continue;
    }
    const antes = naEquipe(escolhido.userId);
    const totalAntes = total.get(escolhido.userId) ?? 0;
    decisoes.push({ conversaId: item.id, equipeId: item.equipeId, userId: escolhido.userId, cargaAntes: antes, totalAntes });
    carga.set(chaveCarga(escolhido.userId, item.equipeId), antes + 1);
    total.set(escolhido.userId, totalAntes + 1);
    recebidas.set(escolhido.userId, (recebidas.get(escolhido.userId) ?? 0) + 1);
  }
  return { decisoes, semVaga };
}

function melhor(a, b, naEquipe, total, ultima) {
  const ca = naEquipe(a.userId), cb = naEquipe(b.userId);
  if (ca !== cb) return ca < cb;
  const ta = total.get(a.userId) ?? 0, tb = total.get(b.userId) ?? 0;
  if (ta !== tb) return ta < tb;
  const ua = ultima.get(a.userId) ?? 0, ub = ultima.get(b.userId) ?? 0;
  if (ua !== ub) return ua < ub;
  return a.nome.localeCompare(b.nome) < 0;
}
