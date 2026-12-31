// What to say of each situation, in Portuguese, as blocks of text. Presentation only: no rule of the process is here, a code without a
// phrase is shown as it came, and what the answer does not say is said to be unknown.
import { codes, KEEPS, unread } from './flow.js'

const SAID = {
  // codes of SAWE
  NO_PROFILE: 'nenhum perfil foi informado',
  PROFILE_UNREADABLE: 'o perfil, ou o domínio dele, não pôde ser lido; confira o nome e a pasta de configuração',
  UNKNOWN_CONSUMER: 'o perfil não declara o consumidor panel; acrescente-o em operations.consumers',
  CONSUMERS_INVALID: 'a lista de consumidores do perfil está errada; host.diagnose@1 diz por quê',
  ROLE_ACTIONS: 'o perfil é de antes da 1.4.0; actions passou para operations.consumers',
  UNKNOWN_CAPABILITY: 'o perfil não lista esta consulta para o consumidor panel',
  POLICY_UNAVAILABLE: 'a política não pôde ser consultada',
  REQUEST_FAILED: 'a consulta falhou',
  CHECK_FAILED: 'uma verificação falhou',
  // next steps
  await_operation: 'aguardar a operação em andamento',
  technical_review: 'revisão técnica',
  architectural_review: 'revisão arquitetural',
  reassessment: 'reavaliação',
  corrections: 'correções',
  validation: 'validação',
  maintainer_review: 'revisão do mantenedor',
  implementation: 'implementação',
  correction: 'correção',
  gates_pending: 'verificações pendentes',
  merged: 'mesclado',
  closed_unmerged: 'fechado sem merge',
  // what holds it
  findings_unresolved: 'achados sem solução',
  findings_unknown: 'não se sabe se há achados sem solução',
  merge_not_recommended: 'nenhum parecer vigente recomenda o merge',
  pending_operations: 'operações em andamento',
  reassessment_required: 'falta reavaliar uma correção',
  revalidation_required: 'falta revalidar na revisão atual',
  reviews_not_current: 'as revisões não são da revisão atual',
  stages_missing: 'faltam etapas',
  required_checks_unknown: 'não se sabe o resultado das checagens obrigatórias',
  checks_failed: 'checagens falharam',
  checks_pending: 'checagens em andamento',
  merge_conflict: 'conflito de merge',
  draft: 'a PR é um rascunho',
  operation_outcome_unproven: 'uma operação terminou sem prova do efeito',
  administrative_not_ready: 'falta provar que a PR está administrativamente pronta',
  checks_approval_required: 'as checagens esperam alguém autorizar a execução delas',
  checks_action_required: 'uma checagem pede uma ação de alguém',
  checks_missing: 'uma checagem obrigatória não apareceu',
  checks_unknown: 'não se sabe o resultado de uma checagem',
  mergeable_unknown: 'não se sabe se há conflito de merge',
  conflicting_decisions: 'os pareceres se contradizem',
  reconciliation_required: 'há uma contradição a resolver',
  consolidation_required: 'falta um parecer que considere todos os outros',
  additional_review_required: 'um parecer pediu mais uma revisão',
  classification_unresolved: 'não se sabe a classe do trabalho',
  impact_unknown: 'o impacto na arquitetura não foi declarado',
  operation_in_progress: 'uma operação já está fazendo isso',
  operation_overlap_unknown: 'não se sabe se uma operação já está fazendo isso',
  // findings
  open: 'aberto',
  awaiting_reassessment: 'corrigido, falta reavaliar',
  unknown: 'desconhecido',
  // operations
  intended: 'intenção registrada',
  submitted: 'despachada',
  worker_completed: 'terminou, sem prova do efeito',
  uncertain: 'incerta',
  committed: 'concluída, com prova',
  failed: 'falhou',
  not_committed: 'não teve efeito',
  abandoned: 'abandonada',
  live: 'em execução',
  exited: 'encerrado',
  unverifiable: 'não dá para verificar',
  // gaps and sources
  merge: 'merge',
  allow_checks: 'autorizar a execução das checagens no GitHub',
  cleanup: 'remover o que sobrou do trabalho',
  follow_up: 'o que fazer com um achado que não bloqueia',
  delivery_attribution: 'quem fez a entrega',
  global_capacity: 'a ocupação de todos os workers',
  unregistered_operations: 'operações que ninguém registrou',
  decisions_outside_the_sources: 'decisões tomadas fora do GitHub e do journal',
  delivering_pr: 'qual PR entrega esta issue',
  finding_disposition: 'o que foi feito de um achado',
  recorded_outcome: 'como terminou uma operação',
  published_evidence: 'uma publicação da PR',
  kind_of_target: 'se o trabalho é uma issue ou uma PR',
  only_candidates_are_known: 'só se conhecem candidatas',
  taken_as_a_pr_without_an_answer: 'foi lido como PR, sem confirmação',
  not_configured: 'não configurado',
  not_consulted: 'não consultado',
  not_searched: 'não procurado',
  not_readable: 'não dá para ler daqui',
  partial: 'lida em parte',
  unavailable: 'não lida',
}
const NEEDS = { wait: 'esperar', human: 'uma pessoa', correction: 'uma correção', report: 'um parecer', evidence: 'uma evidência' }
const SETTLED = ['resolved', 'not_blocking']
const NO_JOURNAL = 'there is no journal yet', NO_PR = 'no PR is known to deliver this'
// The sentences of SAWE that are not codes. The Portuguese takes the place of the English.
const SENTENCES = {
  [NO_JOURNAL]: 'ainda não há journal nesta pasta de estado',
  [NO_PR]: 'não se conhece uma PR que entregue esta issue',
  'no PR was read': 'nenhuma PR foi lida',
  'the PR was not read': 'a PR não foi lida',
  'no report to judge': 'não há parecer para avaliar',
  'no dispatch or worktree is known': 'não se conhece despacho nem worktree deste trabalho',
}
const SOURCES = { github: 'GitHub', journal: 'journal', orca: 'Orca', acp_validator: 'validador dos pareceres' }

export const code = (one) => (Object.hasOwn(SENTENCES, one) ? SENTENCES[one] : Object.hasOwn(SAID, one) ? `${SAID[one]} (${one})` : String(one))
const source = (one) => (Object.hasOwn(SOURCES, one) ? SOURCES[one] : one)
export const time = (at) => new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const block = (title, items, more = {}) => ({ title, items: items.map((one) => (typeof one === 'string' ? { text: one } : one)), ...more })
const from = (one) => (one?.quote?.text ? { quote: String(one.quote.text) } : {})

const ERRORS = {
  'no-workspace': () => ['Nenhum workspace em foco', ['Abra um workspace no Orca. O painel mostra o trabalho dele.']],
  'E-01': ({ unknown }) => ['Workspace não suportado', [unknown
    ? 'O Orca não disse em que máquina este workspace está, e por isso nada foi consultado.'
    : 'Este workspace está em outra máquina. A sawe deste computador responderia sobre outra instalação, e por isso nada foi consultado.']],
  'E-02': ({ folders }) => (folders === false
    ? ['As pastas-base precisam ser caminhos completos', ['Corrija a pasta de configuração ou a de estado em Settings > Plugins > SAWE.']]
    : ['A sawe não foi encontrada', ['Informe o caminho dela em Settings > Plugins > SAWE. No terminal, command -v sawe mostra o caminho.']]),
  'E-03': () => ['A sawe não respondeu a tempo', ['O processo foi encerrado. Tente de novo.']],
  'E-04': () => ['A sawe respondeu algo que não é do contrato', ['Confira se a versão instalada é a 1.4.0 ou mais nova.']],
  'E-06': ({ codes: told }, view) => ['O perfil não reconhece o painel', [
    ...told.map(code), `Configuração lida em ${view.folders.config}`, 'Corrija o perfil, ou escolha Trocar perfil.']],
  'E-08': ({ codes: told }) => ['A consulta ao trabalho foi negada', [
    ...told.map(code), 'Falta o opa nas pastas informadas em Settings > Plugins > SAWE, ou falta a política no domínio.']],
  'E-09': ({ codes: told }, view) => ['A consulta falhou', [...told.map(code), ...(/^#?\d+$/.test(view.association?.target ?? '')
    ? [`Falta o repositório em ${view.association.target}. Escolha Trocar trabalho e informe DONO/REPO#${view.association.target.replace('#', '')}`] : []), 'O trabalho pode não ser deste perfil. Troque o trabalho ou o perfil, e veja o diagnóstico.']],
  'E-10': ({ codes: told }) => ['A sawe não respondeu à consulta', told.map(code)],
}

const KIND = {
  action: (step) => `Recomendação: ${step}`,
  waiting: (step) => `Espera: ${step}`,
  reconciliation: (step) => `Alguém precisa resolver uma contradição ou uma dúvida: ${step}`,
  pending_stage: (step) => `Etapa que falta: ${step}`,
  terminal: (step) => `Acabou: ${step}`,
  unknown: () => 'Não se sabe qual é o próximo passo',
  unavailable: () => 'Não há próximo passo: uma fonte necessária não foi lida',
}

const FIX = {
  'gh-auth': 'o gh não confirmou o login no GitHub. No terminal, gh auth status diz por quê, e gh auth login o refaz',
  orca: 'a CLI do Orca não respondeu',
  'orca-workers': 'a lista de workers do Orca não foi lida inteira',
  opa: 'o opa não foi encontrado',
  journal: 'o journal não pode ser lido por esta versão',
}
/** Which tool is missing. The diagnosis is about the installation, and changes nothing of the work. */
export function diagnosis(doctor) {
  if (!doctor) return []
  if (doctor.kind !== 'answer') return ['O diagnóstico não respondeu']
  const { checks } = doctor.answer.result ?? doctor.answer.details ?? {}
  if (Array.isArray(checks) && checks.length) {
    const failed = checks.filter((one) => one.ok !== true)
    return failed.length ? failed.map((one) => `Verificação que ${one.ok === false ? 'falhou' : 'não se sabe'}: ${one.check}${Object.hasOwn(FIX, one.check) ? `, ${FIX[one.check]}` : ''}`) : ['Todas as verificações do diagnóstico funcionam']
  }
  const told = codes(doctor.answer)
  if (!told.length) return ['O diagnóstico não trouxe nenhuma verificação']
  if (told.includes('UNKNOWN_CAPABILITY')) return ['Para o painel dizer que ferramenta falta, acrescente "host.doctor@1" à lista do consumidor panel, no perfil']
  return [`O diagnóstico não respondeu: ${told.map(code).join(', ')}`]
}

function work(result, view, doctor) {
  const now = result.now ?? {}, { journal } = result.sources ?? {}
  const none = journal?.why === NO_JOURNAL, named = names(result)
  const step = now.next == null ? 'desconhecido' : code(now.next)
  const phrase = Object.hasOwn(KIND, now.next_kind) ? KIND[now.next_kind](step) : `${step}, do tipo ${now.next_kind ?? 'desconhecido'}`
  const next = block('Próximo passo', [
    { text: phrase, strong: true },
    ...(now.next == null && now.why ? [`Por quê: ${code(now.why)}`] : []),
    ...(now.why === NO_PR ? ['Se já existe uma PR, troque o trabalho para ela'] : []),
    ...(none ? [{ text: `Não há journal nesta pasta de estado: ${view.folders.state}. Confira se é a de quem coordena.`, warning: true }] : []),
    ...unread(result).map(([name, one]) => ({ text: `Fonte ${source(name)}: ${code(one.status)}`, warning: true })),
    ...diagnosis(doctor),
    ...(result.decisions ?? []).map((one) => `Decisão de uma pessoa: ${code(one.decision)}${one.finding ? `, ${named(one.finding)}` : ''}${
      'ready' in one ? `. ${one.ready === true ? 'Pode ser tomada' : one.ready === false ? 'Ainda não pode ser tomada' : 'Não se sabe se já pode ser tomada'}` : ''}`),
  ])
  const holds = now.impediments ? Object.entries(now.impediments) : null
  const impediments = holds
    ? block(`Impedimentos (${holds.length})`, holds.length ? holds.map(([one, needs]) => `${code(one)}. Precisa de: ${NEEDS[needs] ?? needs}`) : ['Nenhum'])
    : block('Impedimentos', ['A resposta não diz se há impedimentos'])
  return [next, impediments, findings(result.findings, Object.hasOwn(now.impediments ?? {}, 'findings_unknown'), named), operations(result.operations, none, view, result.reduced?.operations), unknown(result)]
}

const many = (one) => (Array.isArray(one) ? one.length : one)
const REDUCED = { quotes: 'citações', records: 'pareceres substituídos', operations: 'operações terminadas', settled_findings: 'achados resolvidos, sem detalhes' }
const name = (key) => String(key).split(':').at(-1)
/** Each review numbers its own findings: two of them may have the same name, and then the review that raised it is told too. */
function names(result) {
  const items = Array.isArray(result.findings?.items) ? result.findings.items : []
  const keys = new Set([...items.map((one) => one.key), ...(result.decisions ?? []).map((one) => one.finding)].filter(Boolean).map(String))
  return (key) => {
    if ([...keys].filter((one) => name(one) === name(key)).length < 2) return name(key)
    const { origin } = items.find((one) => one.key === key) ?? {}
    return `${name(key)} (do parecer ${origin ?? String(key).split(':').at(-2)})`
  }
}

/** `unjudged`: SAWE read everything, and no review in force says whether there is something to correct. An empty list is no absence then. */
function findings(given, unjudged, named) {
  if (!Array.isArray(given?.items)) return block('Achados em aberto', ['A resposta não diz se há achados'])
  const open = given.items.filter((one) => !SETTLED.includes(one.state)), read = given.complete === true, whole = read && !unjudged
  const why = read ? 'nenhum parecer vigente avaliou esta revisão por completo' : 'a leitura não foi completa'
  const none = read ? 'Nenhum achado registrado. Não se sabe se há algo a corrigir' : 'Não se sabe se há achados'
  return block(`Achados em aberto (${whole ? open.length : open.length ? `pelo menos ${open.length}` : 'não se sabe'})`, [
    ...open.map((one) => ({ text: [named(one.key ?? one.id ?? 'sem nome'), one.severity, code(one.state ?? 'unknown')].filter(Boolean).join(', '), ...from(one) })),
    ...(whole ? (open.length ? [] : ['Nenhum']) : [`${open.length ? 'Pode haver outros' : none}: ${why}`]),
  ])
}

/** `apart`: those that the answer left out to be shorter. They ended, and are still operations of this work. */
function operations(given, none, view, apart) {
  if (none) return block('Operações', [`Não se sabe: não há journal em ${view.folders.state}`])
  if (!Array.isArray(given?.items) || !['recorded', 'none_recorded'].includes(given.status)) return block('Operações', ['Não foi possível ler as operações'])
  const out = apart ? many(apart) : 0
  const items = given.items.map((one) => ({
    text: [
      one.purpose ? code(one.purpose) : one.capability ?? 'finalidade desconhecida',
      code(one.recorded_state ?? 'unknown'),
      ...(one.observed_now ? [`agora: ${one.observed_now.liveness ? code(one.observed_now.liveness) : code(one.observed_now.answer)}`] : []),
      ...(one.superseded_by ? [`superada por ${one.superseded_by}`] : []),
    ].join('; '),
    operation: one.id,
  }))
  if (out) items.push(`${out === 1 ? 'Mais 1 terminada, que' : `Mais ${out} terminadas, que`} a resposta deixou de fora por tamanho`)
  return block(`Operações (${given.items.length + (Number(out) || 0)})`, items.length ? items : ['Nenhuma operação registrada para este trabalho'])
}

function unknown(result) {
  const apart = Object.entries(result.sources ?? {}).filter(([, one]) => !['read', 'partial', 'unavailable'].includes(one.status))
  const hidden = [...Object.values(result.sources ?? {}), result.now ?? {}].some((one) => one.why_withheld)
  const items = [
    ...unread(result).map(([one, told]) => `Fonte ${source(one)}: ${code(told.status)}${told.why ? `, ${code(told.why)}` : ''}`),
    ...apart.map(([one, told]) => `Fonte ${source(one)}: ${code(told.status)}${told.why ? `, ${code(told.why)}` : ''}`),
    ...(result.gaps ?? []).map((one) => `${code(one.what)}: ${code(one.why)}`),
    ...(hidden ? ['Há uma razão que a resposta não traz'] : []),
    ...(result.reduced ? [`A resposta foi encurtada: ${Object.entries(result.reduced).map(([one, count]) => `${REDUCED[one] ?? one}: ${many(count)}`).join(', ')}`] : []),
    ...(result.gaps ? [] : ['A resposta não diz que lacunas há']),
  ]
  return block('O que não se sabe', items.length ? items : ['Nenhuma lacuna foi dita'])
}

/** `{ title, items }` for each part, the first one saying what happened. `old` is the reading of before, if it is what is shown. */
export function blocks(found, view) {
  if (found.id === 'E-05') return []
  if (found.id === 'E-07') {
    return [block('Trabalhos pendentes deste perfil', found.failed ? ['Não foi possível ler as sugestões', ...found.codes.map(code)]
      : found.targets.length ? found.targets.map((one) => ({ text: one, target: one }))
        : [`Nenhuma operação pendente registrada nesta pasta de estado: ${view.folders.state}`])]
  }
  if (found.result) return work(found.result, view, found.doctor)
  const [title, items] = ERRORS[found.id](found, view)
  const wrong = block(title, items, { warning: true })
  if (!KEEPS.has(found.id) || !view.last) return [wrong]
  return [wrong, ...old(view)]
}

export const old = (view) => [
  block(`Leitura velha, das ${time(view.last.at)}`, ['O que segue é da última leitura que deu certo, e pode ter mudado.'], { warning: true }),
  ...work(view.last.answer.result, view)]

/** The events of one operation. */
export function events(found) {
  if (found.kind !== 'answer') return ['A consulta à operação não terminou']
  if (found.answer.status !== 'ok') return codes(found.answer).map(code)
  const { result } = found.answer
  return [`Estado: ${code(result.state)}`, ...(Array.isArray(result.events) ? result.events : []).map((one) => `${new Date(one.at * 1000).toLocaleString('pt-BR')}: ${one.kind}${
    one.by?.consumer ? `, por ${one.by.consumer}` : ''}`), ...(Array.isArray(result.events) ? [] : ['A resposta não traz os eventos'])]
}
