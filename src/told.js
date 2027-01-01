// What to say of each situation, in Portuguese, as blocks of text. Presentation only: no rule of the process is here, a code without a
// phrase is shown as it came, and what the answer does not say is said to be unknown.
import { checksOf, codes, failure, KEEPS, NO_JOURNAL, noJournalIn, OLD_MS, planFor, planOf, unread } from './flow.js'
import { coverage, groupOf, isNothing, stateOf } from './list.js'
import { address, command, copied, named as reference, publication, site } from './out.js'

const SAID = {
  // codes of SAWE
  NO_PROFILE: 'nenhum perfil foi informado',
  PROFILE_UNREADABLE: 'o perfil, ou o domínio dele, não pôde ser lido; confira o nome e a pasta de configuração',
  UNKNOWN_CONSUMER: 'o perfil não declara o consumidor panel; acrescente-o em operations.consumers',
  CONSUMERS_INVALID: 'a lista de consumidores do perfil está errada; host.diagnose@1 diz por quê',
  ROLE_ACTIONS: 'o perfil é de antes da 1.4.0; actions passou para operations.consumers',
  UNKNOWN_CAPABILITY: 'o perfil não lista esta consulta para o consumidor panel',
  UNKNOWN_OPERATION: 'a operação não foi encontrada no journal',
  POLICY_UNAVAILABLE: 'a política não pôde ser consultada',
  REQUEST_FAILED: 'a consulta falhou',
  CHECK_FAILED: 'uma verificação falhou',
  // what the panel itself found
  'E-02': 'a sawe não pôde ser iniciada',
  'E-03': 'a sawe não respondeu a tempo',
  'E-04': 'a sawe respondeu algo que não é do contrato',
  invalid_params: 'o nome não serve',
  invalid: 'veio fora da forma do contrato',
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
  resolved: 'resolvido',
  not_blocking: 'não bloqueia',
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
  not_found: 'não encontrado',
  found: 'encontrada',
  // why something is not known or not done: findings
  never_blocking: 'nunca impediu o merge',
  assessed_at_snapshot: 'avaliado nesta revisão',
  correction_not_assessed: 'a correção ainda não foi avaliada',
  no_prevailing_observation: 'nenhuma avaliação prevalece sobre as outras',
  conflicting_observations: 'as avaliações se contradizem',
  not_verifiable: 'não dá para verificar',
  snapshot_unknown: 'não se sabe a revisão atual',
  observation_snapshot_unknown: 'não se sabe de que revisão é a avaliação',
  observation_from_other_snapshot: 'a avaliação é de outra revisão',
  // reports
  invalid_json: 'o parecer não é um JSON válido',
  not_an_object: 'o parecer não tem a forma esperada',
  multiple_envelopes: 'há mais de um parecer na mesma publicação',
  protocol_version: 'falta a versão do protocolo no parecer, ou ela está errada',
  unknown_version: 'a versão do protocolo do parecer não é conhecida',
  report_id: 'falta o identificador do parecer, ou ele está errado',
  report_type: 'falta o tipo do parecer, ou ele está errado',
  role: 'falta o papel de quem fez o parecer, ou ele está errado',
  repository: 'falta o repositório no parecer, ou ele está errado',
  pr: 'falta a PR no parecer, ou ela está errada',
  head_sha: 'falta a revisão no parecer, ou ela está errada',
  repository_mismatch: 'o parecer é de outro repositório',
  pr_mismatch: 'o parecer é de outra PR',
  conflicting_report_id: 'dois pareceres têm o mesmo identificador',
  role_mismatch: 'o papel não é o de quem faz este tipo de parecer',
  validator_rejected: 'o validador recusou o parecer',
  not_normatively_verified: 'o parecer não passou pelo validador',
  publication_ambiguous: 'não se sabe qual das publicações é a do parecer',
  review_submission_unknown: 'não se sabe se a revisão foi enviada',
  review_commit_unknown: 'não se sabe de que commit é a revisão',
  review_of_another_commit: 'a revisão é de outro commit',
  conflicting_versions: 'as versões lidas da publicação se contradizem',
  // links between reports
  cyclic_references: 'as referências entre os pareceres formam um ciclo',
  reference_without_force: 'a referência não tem efeito',
  supersedes_other_role: 'tenta substituir um parecer de outro papel',
  supersedes_not_earlier: 'tenta substituir um parecer que não é anterior',
  unknown_finding_link: 'cita um achado que não se conhece',
  ambiguous_finding: 'não se sabe de que achado se trata',
  correction_finding_not_linked: 'a correção não diz de que achado é',
  not_an_admitted_assessment: 'não é uma avaliação admitida',
  supersedes_not_sustained: 'a substituição de um parecer não se sustenta',
  order_unknown: 'não se sabe qual veio antes',
  // operations, and the one that takes the place of another
  association_not_proven: 'a associação com o trabalho não foi provada',
  another_snapshot: 'é de outra revisão',
  snapshot_not_known: 'não se sabe de que revisão é',
  role_not_known: 'não se sabe o papel de quem fez',
  other_findings: 'é sobre outros achados',
  another_report_expected: 'era esperado outro parecer',
  another_contract: 'foi pedida com outro contrato',
  contract_not_compared: 'os contratos não puderam ser comparados',
  effects_not_proven: 'os efeitos não foram provados',
  another_work: 'é de outro trabalho',
  not_covered: 'não cobre tudo o que a outra pediu',
  not_current_then: 'não era da revisão atual naquele momento',
  evidence_contradicted: 'a evidência foi contradita',
  evidence_not_read: 'a evidência não foi lida',
  not_after: 'não veio depois da outra',
  end_known_after_the_proof: 'só se soube do fim dela depois da prova',
  // proofs
  publication_not_named: 'não se sabe qual é a publicação',
  another_text: 'o texto publicado é outro',
  edited: 'a publicação foi editada',
  edition_unknown: 'não se sabe se a publicação foi editada',
  edition_not_known: 'não se sabe se a publicação foi editada',
  date_not_known: 'não se sabe a data',
  not_accepted: 'não foi aceito',
  identity_contradicted: 'a identidade da publicação é contradita',
  another_node: 'é outra publicação no GitHub',
  another_publisher: 'quem publicou foi outra conta',
  another_commit: 'é de outro commit',
  another_report: 'é outro parecer',
  receipt_in_conflict: 'o recibo está em conflito',
  call_unresolved: 'não se sabe o que houve com uma chamada',
  receipt_identity_in_conflict: 'o recibo se contradiz sobre qual é a publicação',
  receipt_of_another_target: 'o recibo é de outro trabalho',
  receipt_not_observed: 'o que o recibo diz não foi visto no GitHub',
  receipt_ambiguous: 'não se sabe qual dos recibos vale',
  receipt_of_another_node: 'o recibo é de outra publicação',
  receipt_not_submitted: 'o recibo é de algo que não foi enviado',
  receipt_submission_unknown: 'o recibo não diz se foi enviado',
  receipt_before_the_execution: 'o recibo é de antes da execução',
  reviews_not_read: 'as revisões não foram lidas',
  comments_not_read: 'os comentários não foram lidos',
  report_not_accepted: 'o parecer não foi aceito',
  // context
  not_traced_to_this_finding: 'nada foi ligado a este achado',
  runtime_not_supported: 'o programa do agente não é suportado',
  not_tracked_yet: 'a operação ainda não foi acompanhada',
  not_proven: 'não foi provado',
  older_than_the_end_of_the_worker: 'o que se viu é de antes do fim do worker',
  // events of an operation
  adopted: 'registrada depois de despachada por fora',
  resource_conflict: 'o lugar dela já estava em uso por outra',
  observed: 'observada no executor',
  call_begun: 'chamada iniciada',
  call_answered: 'chamada respondida',
  call_in_doubt: 'chamada sem resposta certa',
  call_not_sent: 'chamada não enviada',
  associated: 'associada a um recurso',
  receipt_recovered: 'recibo recuperado',
  attempt: 'tentativa registrada',
  reopened: 'reaberta',
  requested: 'pedida por um consumidor',
}
const NEEDS = { wait: 'esperar', human: 'uma pessoa', correction: 'uma correção', report: 'um parecer', evidence: 'uma evidência' }
const SETTLED = ['resolved', 'not_blocking']
const NO_PR = 'no PR is known to deliver this'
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

// The names of a domain: only the words are here. Apart from the codes above, because a domain may give any name to a stage of its own.
const NAMES = {
  stage: {
    implementation: 'implementação', technical_review: 'revisão técnica', architectural_review: 'revisão arquitetural', reassessment: 'reavaliação',
    corrections: 'correções', validation: 'validação', maintainer_review: 'revisão do mantenedor', merge: 'merge',
  },
  action: {
    request_correction: 'pedir uma correção', request_reassessment: 'pedir a reavaliação', request_revalidation: 'pedir a revalidação',
    request_consolidation: 'pedir a consolidação', request_additional_review: 'pedir mais uma revisão', request_merge_decision: 'pedir a decisão de merge',
  },
  // Each one can be answered by yes or by no.
  fact: {
    additional_review_required: 'um parecer pediu mais uma revisão',
    administrative_ready: 'a PR está administrativamente pronta',
    all_required_findings_resolved: 'os achados que impedem o merge estão resolvidos',
    conflicting_operation_pending: 'há outra operação pendente neste trabalho',
    consolidation_required: 'falta um parecer que considere todos os outros',
    correctable_blocking_findings_present: 'há achados que impedem o merge e podem ser corrigidos',
    correction_in_progress: 'há uma correção em andamento',
    merge_recommended: 'um parecer vigente recomenda o merge',
    operation_outcome_unproven: 'uma operação terminou sem prova do efeito',
    reassessment_required: 'falta reavaliar uma correção',
    reconciliation_required: 'há uma contradição a resolver',
    required_checks_passed: 'as checagens obrigatórias passaram',
    required_reviews_current: 'as revisões exigidas são da revisão atual',
    required_stages_reported: 'as etapas exigidas têm relato',
    revalidation_required: 'falta revalidar na revisão atual',
  },
  reason: {
    operation_in_progress: 'uma operação já está fazendo isso',
    operation_overlap_unknown: 'não se sabe se uma operação já está fazendo isso',
    operation_not_accepted: 'a conformidade de uma operação não foi aceita',
  },
  goal: {
    owed_reviews_reported: 'as revisões devidas têm parecer',
    correction_awaiting_reassessment: 'uma correção espera a reavaliação',
  },
  status: {
    plan_found: 'o modelo achou um caminho',
    goal_satisfied: 'o objetivo já está atendido, e nenhum passo é previsto',
    search_limit: 'a busca parou no limite, e não se sabe se há um caminho',
    unsolvable_in_model: 'o modelo não acha caminho até o objetivo',
    abstain: 'não se sabe o bastante para prever',
    invalid_model: 'o catálogo de planejamento do perfil é inválido. Ele precisa ser corrigido',
  },
  // what is told of a work, of an operation and of a report, each on its own
  state: { OPEN: 'aberta', CLOSED: 'fechada', MERGED: 'mesclada' },
  required: {
    passed: 'passaram', failed: 'ao menos uma falhou', action_required: 'ao menos uma pede uma ação de alguém', missing: 'ao menos uma não apareceu',
    pending: 'ao menos uma está em andamento', unknown: 'não se sabe o resultado', not_required: 'nenhuma é exigida',
  },
  check: {
    failed: 'falhou', action_required: 'pede uma ação de alguém', missing: 'não apareceu', pending: 'em andamento', unknown: 'não se sabe o resultado',
    passed: 'passou',
  },
  worker: { ended: 'terminou', running: 'em execução', unknown: 'não se sabe', not_observed: 'ninguém acompanhou ainda' },
  claimed: { succeeded: 'que terminou o que foi pedido', failed: 'que falhou', cancelled: 'que foi cancelado', running: 'que ainda está em execução' },
  delivery: {
    confirmed: 'confirmada', associated: 'há algo que a liga a esta operação, sem prova da publicação', consistent: 'só a data e o tipo combinam com esta operação',
    none: 'nenhuma foi vista', not_observed: 'ninguém acompanhou ainda',
  },
  objective: { proven: 'provado', unmet: 'não atingido', unproven: 'não provado', pending: 'não se sabe ainda', not_observed: 'ninguém acompanhou ainda' },
  compliance: { compliant: 'como foi pedido', non_compliant: 'não foi como pedido', unknown: 'não se sabe', not_observed: 'ninguém acompanhou ainda' },
  agent: { compatible: 'é o esperado', incompatible: 'não é o esperado', unverified: 'não foi verificado', not_observed: 'ninguém acompanhou ainda' },
  declared: {
    OPEN: 'aberto', RESOLVED: 'resolvido', WITHDRAWN: 'retirado', PARTIALLY_RESOLVED: 'resolvido em parte', REOPENED: 'reaberto',
    FIX_REPORTED: 'diz que corrigiu', DISPUTED: 'discorda do achado',
  },
  verdict: {
    MERGE_RECOMMENDED: 'recomenda o merge', MERGE_NOT_RECOMMENDED: 'não recomenda o merge', AWAITING_VALIDATION: 'espera a validação',
    NO_BLOCKERS: 'nada que impeça', CHANGES_REQUIRED: 'pede mudanças',
  },
  type: {
    'implementation-report': 'relato de implementação', 'correction-report': 'relato de correção', 'technical-review': 'revisão técnica',
    'architectural-review': 'revisão arquitetural', 'architectural-reassessment': 'reavaliação arquitetural',
  },
  role: { developer: 'quem desenvolve', reviewer: 'quem revisa', architect: 'quem cuida da arquitetura' },
  // why there is no plan
  plan: {
    limit_reached: 'limite da busca', exhausted: 'todos os caminhos do modelo foram olhados', unknown_requirement: 'um requisito é desconhecido',
    not_allowed_at_snapshot: 'não é admitida nesta leitura', guard_unproven: 'uma condição de qualquer plano não foi provada', observation_incomplete: 'a leitura não foi completa',
    terminal: 'o trabalho acabou', snapshot_unknown: 'não se sabe a revisão atual', no_transition_applies: 'nenhuma ação se aplica', overlap_unknown: 'não se sabe se uma operação já faz isso',
    snapshot_changed: 'o trabalho mudou durante a leitura', snapshot_mismatch: 'as leituras são de revisões diferentes',
    source_stale: 'uma fonte mudou durante a leitura', freshness_unknown: 'não se sabe se uma fonte mudou durante a leitura', sources_disagree: 'as fontes se contradizem',
    operation_uncertain: 'não se sabe como ficou uma operação', operation_pending: 'uma operação ainda não terminou',
    execution_identity_conflict: 'a execução vista não é a registrada', execution_identity_unknown: 'não se sabe qual é a execução', execution_incomplete: 'a execução não foi lida inteira',
    execution_unobserved: 'a execução não foi vista', executions_disagree: 'as fontes se contradizem sobre a execução', execution_running: 'uma execução está em andamento',
    execution_unknown: 'não se sabe como está a execução', reconciliation_required: 'há uma contradição a resolver',
    // what is wrong in the catalog, or in what it was given
    limit: 'limite fora do permitido', type: 'valor do tipo errado', unknown_key: 'chave que não existe', missing: 'falta um campo', fact_name: 'nome que não serve',
    schema_version: 'versão do formato que não se conhece', transition_invalid: 'transição inválida', name_collision: 'dois nomes viram o mesmo',
    unknown_transition: 'transição que o domínio não declara', duplicate_action: 'ação repetida', capability_mismatch: 'capacidade diferente da declarada',
    unknown_capability: 'capacidade que o domínio não declara', unknown_contract: 'contrato que não existe', contract_capability: 'contrato de outra capacidade',
    effect_value: 'efeito com valor que não serve', goal_name: 'nome de objetivo que não serve', goal_empty: 'objetivo sem nenhum fato', unknown_goal: 'objetivo que não existe',
    fact_value: 'fato com valor que não serve', effect_on_bound_fact: 'efeito sobre um fato que nenhum plano muda', unknown_fact: 'fato que a leitura não diz',
    duplicate_source: 'fonte repetida', source_kind: 'tipo de fonte que não existe', operation_state: 'estado de operação que não serve', coverage_incoherent: 'a leitura se contradiz sobre o que falta',
    origin: 'origem de um fato que não serve', unknown_source: 'fonte que não está na leitura', source_out_of_scope: 'fonte de outro trabalho', source_unrevised: 'fonte sem revisão',
    revision_mismatch: 'fonte de outra revisão', gap_missing: 'falta dizer por que um fato é desconhecido', fact_unsourced: 'fato sem fonte', contradiction: 'a leitura se contradiz',
    worker_status: 'estado de worker que não existe', result_status: 'estado de resultado que não existe',
    ir_form: 'modelo fora da forma', ir_version: 'versão do modelo que não se conhece', symbol_mismatch: 'símbolo que não é o do nome', symbol_not_bijective: 'dois nomes com o mesmo símbolo',
    parameters_unsupported: 'ação com parâmetros', undeclared_fact: 'fato que o modelo não declara', domain_mismatch: 'modelo de outro domínio', init_not_exclusive: 'fato verdadeiro e falso',
    undeclared_action: 'ação que o modelo não declara',
  },
}
/** Whether there is a phrase for a name of a domain. The CI asks it for each one that SAWE declares. */
export const translated = (kind, name) => Object.hasOwn(NAMES[kind], name)
/** The phrase, if there is one, and always the name. Nothing is decided by it. */
const word = (kind, name) => (translated(kind, name) ? `${NAMES[kind][name]} (${name})` : String(name))

/** Whether there is a phrase for a code. The CI asks it for each one that SAWE declares. */
export const known = (one) => Object.hasOwn(SENTENCES, one) || Object.hasOwn(SAID, one)
export const code = (one) => (Object.hasOwn(SENTENCES, one) ? SENTENCES[one] : Object.hasOwn(SAID, one) ? `${SAID[one]} (${one})` : String(one))
const source = (one) => (Object.hasOwn(SOURCES, one) ? SOURCES[one] : one)
export const time = (at) => new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
/** How long ago it was read, which goes on without asking anything, and whether that is old. */
export function age(at, now = Date.now(), failed = false) {
  const passed = Math.max(0, now - Date.parse(at)), minutes = Math.floor(passed / 60_000), is = failed || passed > OLD_MS
  const ago = minutes < 1 ? 'há menos de 1 min' : minutes < 60 ? `há ${minutes} min` : minutes < 48 * 60 ? `há ${Math.floor(minutes / 60)} h` : `há ${Math.floor(minutes / 1440)} dias`
  return { old: is, text: `${is ? 'Leitura velha: lido' : 'Lido'} ${ago}, às ${time(at)}` }
}
/** After a failure. `set`: a signal came, and waits for that time. */
export const waiting = (retry, set, button = 'Atualizar') => (set ? `O painel tentará de novo às ${time(retry)}.` : `Depois da falha, o painel só volta a consultar sozinho a partir das ${time(retry)}, se houver um sinal.`) + ` ${button} tenta na hora.`
export const signals = (agents) => `O painel consulta ao abrir, ao trocar de workspace${agents ? ', quando um agente deste trabalho para' : ''} e quando você escolhe Atualizar. Ele não consulta em intervalos: um merge feito fora do Orca pode não aparecer até a próxima consulta. Veja sempre há quanto tempo foi lido.${
  agents ? ' O estado do agente só diz quando consultar, e não prova que algo terminou.' : ' O Orca não avisa o painel quando um agente para: falta a permissão agent:read, ou este Orca não a tem.'}`
const block = (title, items, more = {}) => ({ title, items: items.map((one) => (typeof one === 'string' ? { text: one } : one)), ...more })
const from = (one) => (one?.quote?.text ? { quote: String(one.quote.text) } : {})

const SETTINGS = 'Settings > Plugins > SAWE'
const RELATIVE = ['As pastas-base precisam ser caminhos completos', [`Corrija a pasta de configuração ou a de estado em ${SETTINGS}.`]]
const also = ({ others }) => (others.length ? [`Há outra instalação em: ${others.join(', ')}`] : [])

/** DG-01 and DG-02: there is no sawe to ask, and one that the settings do not name is never used in the place of the one they name. */
function missing(place) {
  if (place.given && !place.program) return ['O caminho informado da sawe está errado', [`${place.given} não existe, ou não é o caminho completo de um programa que se possa executar.`,
    `Corrija-o em ${SETTINGS}, ou deixe-o vazio para o painel procurar.`, ...also(place).map((one) => `${one}. Não foi usada no lugar`)]]
  if (place.program) return ['A sawe não pôde ser iniciada', [`O programa em ${place.program} não abriu. Instale a sawe de novo, ou informe outro caminho em ${SETTINGS}.`]]
  return ['A sawe não foi encontrada', [`Procurei em: ${place.searched.join(', ')}`, `Informe o caminho dela em ${SETTINGS}. No terminal, command -v sawe mostra o caminho.`]]
}

const ERRORS = {
  'no-workspace': () => ['Nenhum workspace em foco', ['Abra um workspace no Orca. O painel mostra o trabalho dele.']],
  'E-01': ({ unknown }) => ['Workspace não suportado', [unknown
    ? 'O Orca não disse em que máquina este workspace está, e por isso nada foi consultado.'
    : 'Este workspace está em outra máquina. A sawe deste computador responderia sobre outra instalação, e por isso nada foi consultado.']],
  'E-02': ({ folders }, view) => (folders === false ? RELATIVE : missing(view.place)),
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

function step(next, kind) {
  const told = next == null ? 'desconhecido' : code(next)
  return Object.hasOwn(KIND, kind) ? KIND[kind](told) : `${told}, do tipo ${kind ?? 'desconhecido'}`
}

const FIX = {
  'gh-auth': 'o gh não confirmou o login no GitHub. No terminal, gh auth status diz por quê, e gh auth login o refaz',
  orca: 'a CLI do Orca não respondeu',
  'orca-workers': 'a lista de workers do Orca não foi lida inteira',
  opa: 'o opa não foi encontrado',
  journal: 'o journal não pode ser lido',
}
const WELL = 'Todas as verificações do diagnóstico funcionam'
/** Which tool is missing. The diagnosis is about the installation, and changes nothing of the work. `but`: the checks that were already told. */
export function diagnosis(doctor, but = []) {
  if (!doctor) return []
  if (doctor.kind !== 'answer') return ['O diagnóstico não respondeu']
  const checks = checksOf(doctor)
  if (checks?.length) {
    const failed = checks.filter((one) => one.ok !== true && !but.includes(one.check))
    return failed.length ? failed.map((one) => `Verificação que ${one.ok === false ? 'falhou' : 'não se sabe'}: ${one.check}${Object.hasOwn(FIX, one.check) ? `, ${FIX[one.check]}` : ''}`) : [WELL]
  }
  const told = codes(doctor.answer)
  if (!told.length) return ['O diagnóstico não trouxe nenhuma verificação']
  if (told.includes('UNKNOWN_CAPABILITY')) return ['Para o painel dizer que ferramenta falta, acrescente "host.doctor@1" à lista do consumidor panel, no perfil']
  return [`O diagnóstico não respondeu: ${told.map(code).join(', ')}`]
}

// Why is in the quotation: another format, or no access. The panel cannot tell which.
const unreadable = (one) => ({ text: `O journal em ${one.path} não pode ser lido`, warning: true, ...detailed(one) })
const noJournal = ({ path }) => ({ text: `Não há journal em ${path}. Confira se a pasta de estado é a de quem coordena.`, warning: true })
const detailed = (one) => (one.detail ? { quote: String(one.detail) } : {})
const OF = { profile: 'Perfil', domain: 'Domínio' }

/** What the diagnosis without a profile says of this machine: every one that is wrong, and what is only to be known. */
function installation({ diagnosis: found, place }) {
  if (found.kind === 'misconfigured') return { wrong: RELATIVE.flat().map((text) => ({ text, warning: true })), facts: [] }
  if (found.kind === 'absent') return { wrong: missing(place).flat().map((text) => ({ text, warning: true })), facts: [] }
  const used = [`A sawe em uso é ${place.program}`, ...also(place)]
  const checks = checksOf(found)
  if (found.kind === 'foreign') {
    return { wrong: [{ text: `O que está em ${place.program} respondeu algo que não é do contrato. Pode ser uma sawe anterior à 1.4.0, ou outro programa`, warning: true }], facts: also(place) }
  }
  if (!checks?.length) {
    const told = failure(found)
    return { wrong: [{ text: `O diagnóstico não respondeu: ${(told?.codes.length ? told.codes : [told?.id ?? 'E-04']).map(code).join(', ')}`, warning: true }], facts: used }
  }
  const { version } = found.answer.result ?? found.answer.details, wrong = [], facts = [...used]
  const bad = (text, one = {}) => wrong.push({ text, warning: true, ...detailed(one) })
  facts.push(typeof version === 'string' ? `Versão da sawe: ${version}` : 'Versão não informada: é anterior à 1.5.0')
  const config = checks.find((one) => one.check === 'config-dir')
  if (config?.ok === false) bad(`Não há configuração em ${config.path}. No terminal, sawe-setup cria uma`)
  else if (!checks.some((one) => String(one.check).startsWith('profile:'))) bad(`Não há nenhum perfil${config?.path ? ` em ${config.path}` : ''}. No terminal, sawe-setup --repository DONO/REPO cria um`)
  for (const one of checks.filter((check) => check.ok !== true && check !== config)) {
    const [, kind, name] = /^(profile|domain):(.*)$/s.exec(one.check) ?? []
    if (kind) bad(`${OF[kind]} com erro: ${name}`, one)
    else if (one.check === 'opa') bad('Falta o opa nas pastas informadas. Sem ele, nenhum trabalho pode ser consultado')
    else if (one.check === 'journal') wrong.push(unreadable(one))
    else bad(`Verificação que ${one.ok === false ? 'falhou' : 'não se sabe'}: ${one.check}`, one)
  }
  const journal = checks.find((one) => one.check === 'journal')
  if (journal?.ok === true) {
    if (journal.present === false) wrong.push(noJournal(journal))
    else facts.push(journal.present === true ? `Há journal em ${journal.path}` : `O journal seria ${journal.path}. ${UNSAID}`)
  }
  return { wrong, facts }
}
const UNSAID = 'Esta versão da sawe não diz se o journal existe'

/** What an empty list of pending operations means, `of` those profiles. An installation that does not say that there is a journal says less. */
function nothing(found, view, of) {
  const journal = checksOf(found)?.find((one) => one.check === 'journal')
  if (journal?.ok === true && journal.present === true) return [`Há journal em ${journal.path}, e nenhuma operação pendente ${of}`]
  if (journal?.ok === true && journal.present === false) return [noJournal(journal)]
  if (journal && journal.ok !== true) return [unreadable(journal)]
  return [`Nenhuma operação pendente registrada nesta pasta de estado: ${view.folders.state}`, UNSAID]
}

/** The diagnosis that a person asks for. `doctor` is there only with a profile, and says also of gh and of Orca. */
export function report(found, doctor, view) {
  const { wrong, facts } = installation({ ...found, diagnosis: found })
  const more = doctor ? diagnosis(doctor, (checksOf(found) ?? []).map((one) => one.check)) : []
  const failed = more.filter((one) => one !== WELL)
  // With a profile, doctor is left out only because of what this diagnosis says. It is to be known, and is not one more thing to put right.
  const skipped = !doctor && view.workspace && view.remote === false && view.association
  const items = [
    ...(view.remote === false || !view.workspace ? [] : ['O workspace em foco não é deste computador, ou não se sabe. O que segue é só deste computador']),
    ...wrong, ...failed.map((text) => ({ text, warning: true })),
    ...(wrong.length + failed.length ? [] : [doctor ? WELL : 'O que está instalado funciona. O login do gh e o Orca só são verificados com um perfil associado']),
    ...(skipped ? ['O gh e o Orca não foram verificados, porque essa verificação depende do que falhou aqui'] : []),
    ...facts]
  return { wrong: wrong.length + failed.length, blocks: [block('Diagnóstico deste computador', items)] }
}

const PANEL = '"workflow.context@1", "workflow.status@1", "workflow.operation@1" e "host.doctor@1"'
/** The name that Orca gives. With two windows it may be of the other one: only the name lets a person see it. */
export const called = (view) => view.name || 'sem nome'

/** E-05: what is wrong, and what this workspace may be associated with. Only a click associates, also if there is only one. */
function choices(found, view) {
  const { wrong } = installation(found), { profiles, options } = found
  const asked = profiles.filter((one) => one.asked), silent = profiles.filter((one) => !one.asked || one.codes.length)
  const of = (kind) => options.filter((one) => one.kind === kind)
  const choose = (one) => ({ button: `Associar ${one.target}, perfil ${one.profile}`, choose: { profile: one.profile, target: one.target } })
  const pending = of('pending').map(choose), within = (one) => one.workspaces.map((name) => name || 'workspace sem nome').join(', ')
  // A profile that did not answer may have what nobody saw.
  const some = profiles.some((one) => one.targets.length)
  const none = profiles.length && !silent.length && !some ? nothing(found.diagnosis, view, profiles.length === 1 ? `do perfil ${profiles[0].profile}` : `destes perfis: ${profiles.map((one) => one.profile).join(', ')}`)
    .filter((one) => !one.warning) : [] // what is wrong with the journal was already told
  const unheard = silent.length ? [
    { text: `Perguntei a ${asked.length} de ${profiles.length} perfis, e ${profiles.length - silent.length} ${profiles.length - silent.length === 1 ? 'respondeu' : 'responderam'}. Pode haver outros trabalhos pendentes`, warning: true },
    ...silent.map((one) => (!one.asked ? `Perfil ${one.profile}: não foi perguntado, porque há perfis demais`
      : one.codes.includes('UNKNOWN_CAPABILITY') ? `Perfil ${one.profile}: não reconhece o painel (UNKNOWN_CAPABILITY). Em operations.consumers, acrescente o consumidor panel com ${PANEL}`
        : `Perfil ${one.profile}: ${one.codes.map(code).join(', ')}`))] : []
  return [
    ...(wrong.length ? [block('O que está errado na instalação', wrong, { warning: true })] : []),
    block(`Trabalho do workspace ${called(view)}`, ['Este workspace ainda não tem um trabalho. Os outros continuam guardados.']),
    ...(of('here').length ? [block('Trabalho pendente neste lugar', of('here').map((one) => ({
      ...choose(one), text: `Há uma operação pendente neste lugar${one.workspaces.length ? `. O trabalho também está em: ${within(one)}` : ''}` })))] : []),
    ...(of('associated').length || found.more ? [block('Trabalhos de outros workspaces', [
      ...of('associated').map((one) => ({ ...choose(one), text: `Em: ${within(one)}` })),
      ...(found.more ? ['Há workspaces demais, e nem todos foram olhados'] : [])])] : []),
    ...(pending.length + none.length + unheard.length ? [block('Outros trabalhos pendentes', [...pending, ...none, ...unheard])] : []),
    ...(of('profile').length ? [block('Escolher só o perfil', of('profile').map((one) => ({ button: `Usar o perfil ${one.profile}`, choose: { profile: one.profile, target: null } })))] : []),
  ]
}

/** What lets a person recognize the work: the titles, which somebody else wrote, the branch and the worktrees. */
export function about(result) {
  const { issue, pr } = result?.work ?? {}
  return [
    ...(issue ? [{ text: `Issue #${issue.number}`, ...from(issue) }] : []),
    ...(pr ? [{ text: `PR #${pr.number}${pr.branch ? `, branch ${pr.branch}` : ''}`, ...from(pr) }] : []),
    ...(Array.isArray(result?.resources) ? result.resources : []).filter((one) => one.kind === 'worktree').map((one) => ({
      text: [`Worktree ${String(one.id).split('::').at(-1)}`, ...(one.branch ? [`branch ${one.branch}`] : []), ...(one.answer === 'found' ? [] : [code(one.answer ?? 'unknown')])].join(', ') })),
  ]
}

function work(result, view, { doctor, stages, at } = {}) {
  const now = result.now ?? {}
  const none = noJournalIn(result), named = names(result)
  const next = block('Próximo passo', [
    { text: step(now.next, now.next_kind), strong: true },
    ...(now.next == null && now.why ? [`Por quê: ${code(now.why)}`] : []),
    ...(now.why === NO_PR ? ['Se já existe uma PR, troque o trabalho para ela'] : []),
    ...(now.next_kind === 'terminal' && result.work?.issue?.state === 'OPEN' ? [{ text: `A issue #${result.work.issue.number} continua aberta`, warning: true }] : []),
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
  return [next, impediments, summary(result), findings(result.findings, Object.hasOwn(now.impediments ?? {}, 'findings_unknown'), named), ...settled(result.findings, named),
    operations(result.operations, none, view, result.reduced?.operations), ...flow(result, stages, at), records(result), share(view), unknown(result)]
}

// What the answer does not say of an item is said to be missing: it never goes away, and is never told as a no.
const NONE = 'não informado'
const isNone = (one) => one === null || one === undefined || one === ''
const said = (label, value, show = String) => `${label}: ${isNone(value) ? NONE : Array.isArray(value) ? (value.length ? value.map((one) => (isNone(one) ? NONE : show(one))).join(', ') : 'a lista veio vazia') : show(value)}`
const by = (kind) => (one) => word(kind, one)
const yes = (one) => (one === true ? 'sim' : one === false ? 'não' : String(one))
const short = (one) => (/^[0-9a-f]{40,}$/.test(one) ? one.slice(0, 12) : String(one))
const moment = (at) => (Number.isNaN(Date.parse(at)) ? String(at) : new Date(at).toLocaleString('pt-BR'))
const detail = (key, label, items) => ({ key, label, items })

/** What is opened by a click. `others`: somebody else chose the address. One that is not there, or that the panel does not open, has no button. */
function link(url, what, others = false) {
  if (url === undefined) return `Endereço ${what}: ${NONE}`
  const safe = address(url)
  return safe ? { ...(others ? { text: `Este endereço vem de terceiro, e leva a ${site(safe)}` } : {}), open: { url: safe, label: `Abrir o endereço ${what}, em ${site(safe)}` } }
    : `O endereço ${what} não tem a forma que o painel abre`
}

/** The work in short. What did not pass is a list, and only the state of all the required ones says whether they passed. */
function summary(result) {
  const { work: told } = result, now = result.now ?? {}, snapshot = result.snapshot ?? {}, items = []
  for (const [one, name] of told ? [['issue', 'Issue'], ['pr', 'PR']] : []) {
    const given = told[one]
    items.push(given ? { text: `${name} #${given.number}: ${isNone(given.state) ? 'estado não informado' : word('state', given.state)}${given.draft === true ? ', rascunho' : ''}`, list: [link(given.url, one === 'pr' ? 'da PR' : 'da issue')] } : `${name}: não informada`)
  }
  if (!told) items.push('A resposta não diz issue nem PR')
  const head = Object.hasOwn(snapshot, 'head') ? said('HEAD avaliado', snapshot.head, short) : revision(snapshot)
  items.push(head, now.pending_stage === null ? `Etapa que falta: ${now.next_kind === 'unavailable' ? 'não se sabe, porque falta uma leitura' : 'a resposta não aponta nenhuma'}` : said('Etapa que falta', now.pending_stage, by('stage')))
  const required = now.required_checks
  items.push({ text: said('Checagens obrigatórias', required, by('required')), ...(isNone(required) ? {} : { list: [isNone(snapshot.head) ? 'Não se sabe em que HEAD' : `No HEAD avaliado, ${short(snapshot.head)}`] }) })
  if (!Array.isArray(now.checks)) items.push('Checagens que não passaram: a resposta não as informa')
  else {
    items.push(...now.checks.map((one) => ({
      text: `Checagem ${one.required === true ? 'obrigatória' : one.required === false ? 'opcional' : 'que não se sabe se é obrigatória'} ${one.name ?? 'sem nome'}: ${isNone(one.state) ? NONE : word('check', one.state)}`, list: [link(one.url, 'da checagem', true)] })))
    items.push(`${now.checks.length ? 'A resposta só lista as que não passaram' : 'A resposta não lista nenhuma que não passou. Isso não é uma aprovação: vale o estado das obrigatórias'}. As que passaram ela não lista`)
    if (unread(result).some(([name]) => name === 'github')) items.push('O GitHub não foi lido inteiro: pode haver outras')
  }
  return block('Resumo do trabalho', items)
}

const ONLY_READS = 'O comando só consulta. O painel não o executa nem o envia a ninguém. Ele usa o consumidor coordinator: se quem vai usar for outro, troque-o'
const offered = (label, text) => (text ? { copy: { label, text } } : `${label}: não é oferecido, porque um dos valores não pode ser escrito com segurança em um terminal`)
/** Only the names that this panel was given, and the number of the PR, never what somebody wrote about the work. The plan is of the work that the worker asks about, by the reading that it keeps. */
function share(view) {
  const { target, profile } = view.association ?? {}, given = { profile, folders: view.folders }, plan = planFor(target, view.last?.answer.result)
  return block('Para copiar', [
    reference(target) ? { copy: { label: 'Referência do trabalho', text: target } } : 'Referência do trabalho: não pode ser copiada',
    { detail: detail('commands', 'Comandos de consulta', [ONLY_READS,
      ...(view.folders && view.folders.usual?.config !== true ? ['A pasta de configuração não é a de sempre. No terminal, o gh procura o login nela, e pode não achar'] : []),
      offered('Comando do contexto', command('workflow.context@1', target, given)), plan.why ? `Comando do plano: não é oferecido. ${UNASKED[plan.why]}` : offered(plan.pr ? `Comando do plano da PR #${plan.pr}` : 'Comando do plano', command('workflow.plan@1', plan.target, given))]) }])
}

/** The publications, in the order that came. */
function records(result) {
  const { records: given, work: told, reduced } = result
  if (!Array.isArray(given)) return block('Publicações', ['A resposta não diz se há publicações'])
  const gone = reduced?.records ? [`Fora da resposta, por tamanho: ${many(reduced.records)}, já substituídas`] : []
  return block(`Publicações (${given.length})`, [...(given.length || gone.length ? [] : ['Nenhuma na resposta']), ...given.map((one, n) => {
    const url = publication(told?.pr?.url, one.ref)
    return {
      text: `${isNone(one.type) ? one.ref ?? 'sem referência' : word('type', one.type)}: ${one.current === true ? 'vale na revisão atual' : one.current === false ? 'é de outra revisão' : 'não se sabe se vale na revisão atual'}`,
      detail: detail(`record ${one.ref ?? n}`, `Detalhes de ${one.ref ?? 'uma publicação sem referência'}`, [
        said('Tipo', one.type, by('type')), said('Papel', one.role, by('role')), ...(isNone(one.by) ? [] : [said('Feita por', one.by)]),
        isNone(one.about) || typeof one.about === 'string' ? said('Revisão', one.about, short) : revision(one.about),
        said('Vale na revisão atual', one.current, yes), said('Publicada em', one.published_at, moment), said('O que declara', one.declares, by('verdict')),
        said('Sucedida por', one.succeeded_by), ...(one.responds_to ? [said('Responde a', one.responds_to)] : []), ...(one.supersedes ? [said('Substitui', one.supersedes)] : []),
        ...(one.considers ? [said('Considera', one.considers)] : []), ...(one.unverified === true ? ['O validador não a verificou'] : []),
        ...(isNone(one.unsustained) ? [] : [said('A publicação não a sustenta', one.unsustained, code)]),
        ...(url ? [link(url, 'da publicação')] : ['O painel não tem um endereço para abrir esta publicação']),
        copied(one.ref) ? { copy: { label: 'Referência da publicação', text: one.ref } } : 'Referência da publicação: não pode ser copiada'] ) }
  }), ...gone])
}

const YES = (one) => (one === true ? '“sim”' : one === false ? '“não”' : null)
/** A fact that is in the way. What is not known is never told as the contrary. */
const needs = (fact, expected, found) => `${word('fact', fact)}: precisa ser ${YES(expected) ?? 'algo que a resposta não diz'}, e ${YES(found) ? `é ${YES(found)}` : 'não se sabe'}`
/** Of which revision a reading is, by the names that it came with. */
function revision(snapshot) {
  const told = Object.entries(snapshot ?? {}).filter(([, one]) => one === null || typeof one === 'string')
  return told.length ? `Revisão: ${told.map(([name, one]) => `${name} ${one === null ? 'não informada' : /^[0-9a-f]{40,}$/.test(one) ? one.slice(0, 12) : one}`).join(', ')}` : 'Revisão: a resposta não a diz'
}

const REPORT = {
  current: 'há relato verificado da revisão atual', other: 'só há relato de outra revisão', none: 'não há relato',
  unknown: 'não se sabe se há relato, ou de que revisão ele é',
}
const isList = (one) => Array.isArray(one) && one.every((other) => other !== null && typeof other === 'object')
/** Whether the stages have the form of the contract. The panel draws nothing of what it does not understand. */
const isFlow = (one) => one !== null && typeof one === 'object' && (one.path === null || isList(one.path)) && isList(one.actions)
  && one.actions.every(({ unmet, because }) => isList(unmet) && isList(because))

/** The stages and the actions, in the order in which they came. No name decides anything: they may be of any domain. `support`: whether `sawe` takes `stages`. */
function flow(result, support, at) {
  const now = result.now ?? {}, over = now.next_kind === 'terminal', none = (...items) => [block('Fluxo do trabalho', items)]
  if (!Object.hasOwn(now, 'stages')) {
    return none(support === 'yes' ? 'Este domínio não informa as etapas' : support === 'no' ? 'Esta sawe não informa as etapas. O resto do painel não depende disso'
      : 'Não deu para saber se esta sawe informa as etapas, e elas não foram pedidas')
  }
  const { stages } = now
  const wrong = stages === null ? (result.gaps ?? []).some((one) => one.what === 'stages' && one.why === 'invalid') : !isFlow(stages)
  if (wrong) return none({ text: 'As etapas vieram fora da forma do contrato, e não são mostradas', warning: true })
  if (stages === null) {
    const missing = [...unread(result).map(([one, { status }]) => `Fonte ${source(one)}: ${code(status)}`),
      ...(now.next == null && now.why ? [code(now.why)] : []), ...(result.snapshot?.known === false ? ['não se sabe a revisão atual do trabalho'] : [])]
    // SAWE also leaves out of a reading what it does not need, and the answer does not say which of the two it was.
    const maybe = Object.entries(result.sources ?? {}).filter(([, one]) => one.status === 'not_consulted').map(([one, { status, why }]) => `Fonte ${source(one)}: ${code(status)}${why ? `, ${code(why)}` : ''}`)
    const told = [...missing.map((one) => `O que falta: ${one}`), ...maybe.map((one) => `O que pode faltar: ${one}`)]
    return none('Falta uma leitura para dizer as etapas', ...(told.length ? told : ['A resposta não diz qual']))
  }
  const read = [...(at ? [`Leitura das ${time(at)}`] : []), revision(result.snapshot)].join('. ')
  const path = stages.path === null ? ['Este domínio, ou este perfil, não declara uma ordem de relatos'] : stages.path.length ? stages.path.map(({ stage, report, missing }) => ({
    text: `${word('stage', stage)}: ${Object.hasOwn(REPORT, report) ? REPORT[report] : code(report)}`,
    list: [missing === true ? 'O fluxo ainda espera esta etapa' : missing === false ? 'O fluxo não espera mais esta etapa'
      : over ? 'Não se diz se falta, porque o trabalho acabou' : 'Não se sabe se o fluxo ainda espera esta etapa'] })) : ['Nenhum relato é preciso neste trabalho']
  const actions = stages.actions.map((one) => ({
    text: `${word('action', one.action)}: ${one.admitted === true ? 'admitida agora. Admitida agora não é recomendada nem autorizada' : one.admitted === false ? 'barrada' : 'não se sabe se é admitida'}`,
    list: [`Etapa: ${word('stage', one.stage)}`, ...(one.capability ? [`Capacidade: ${one.capability}`] : []), ...(one.human_only === true ? ['É de uma pessoa'] : []),
      ...one.unmet.map(({ fact, expected, found }) => `${YES(found) ? 'Impede' : 'Falta saber'}: ${needs(fact, expected, found)}`),
      ...one.because.map(({ reason, certain }) => `${certain === true ? 'Impede' : 'Dúvida'}: ${word('reason', reason)}`)] }))
  return [block('Relatos deste trabalho', [read, ...path]),
    block('Ações', actions.length ? actions : [over ? 'O trabalho acabou, e não há mais ações' : 'O domínio não declara nenhuma ação'])]
}

const same = (a, b) => a === b || (a !== null && b !== null && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)
  ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((one) => Object.hasOwn(b, one) && same(a[one], b[one])) : JSON.stringify(a) === JSON.stringify(b))
/** Why a plan and the context in sight are not of one moment. They are two readings, and nothing of one is told of the other. */
function apartFrom({ at, plan, pr }, last) {
  const now = last?.answer.result.snapshot ?? {}, then = plan.snapshot ?? {}
  // Of a revision that the reading does not know, nobody can say that it is another one.
  const lost = now.known === false && then.known !== false
  const other = lost ? [] : Object.keys(then).filter((one) => Object.hasOwn(now, one) && !same(then[one], now[one]))
  const is = pr && last && !lost ? planFor('#0', last.answer.result) : {}
  const moved = is.pr && is.pr !== pr ? [`a PR do trabalho agora é a #${is.pr}`] : ['none', 'candidates'].includes(is.why) ? ['o trabalho não tem mais uma PR conhecida nesta leitura'] : []
  return [...moved, ...(lost ? ['a leitura que está à vista não sabe a revisão'] : []), ...other.map((one) => `a revisão é outra (${one})`), ...(last && Date.parse(last.at) > Date.parse(at) ? ['o trabalho foi lido de novo depois dele'] : [])]
}

const SETUP = 'Em um perfil de software de uma instalação existente, sawe-setup --planning acrescenta o que falta. Em outro caso, quem decide é a configuração do perfil'
/** Why nothing was asked (D-P4-20). */
const UNASKED = {
  unread: 'O plano é pedido pela PR do trabalho, e este ainda não foi lido. Escolha Atualizar antes',
  none: 'Ainda não há uma PR conhecida para este trabalho, e só de uma PR há plano',
  candidates: 'O SAWE só conhece candidatas a PR deste trabalho, e não diz qual delas é. Só de uma PR há plano',
  unknown: 'A última leitura não diz qual é a PR deste trabalho, ou se há uma',
}
/** Why there is no plan. It is not an error of the work, and what the answer does not say is not guessed. */
function unplanned(found) {
  const wrong = failure(found), told = found.kind === 'answer' ? codes(found.answer) : []
  if (!told.length) return [`O plano não foi lido: ${code(wrong?.codes[0] ?? wrong?.id ?? 'E-04')}`]
  if (told.includes('UNKNOWN_CAPABILITY')) {
    return ['Esta sawe não tem a consulta do plano, ou o perfil não a lista para o painel. O painel não sabe qual dos dois (UNKNOWN_CAPABILITY)', SETUP]
  }
  if (told.includes('REQUEST_FAILED')) {
    return ['A sawe não informou por que não há plano (REQUEST_FAILED). Pode ser que o perfil não planeje, talvez por escolha, que ele peça um catálogo que esta sawe não oferece, ou que uma leitura tenha falhado', SETUP]
  }
  if (found.answer.status === 'denied') {
    return [`A política recusou a consulta do plano: ${told.map((one) => (one === 'UNSUPPORTED_CAPABILITY' ? `ela não conhece esta consulta (${one})` : code(one))).join(', ')}`,
      told.includes('POLICY_UNAVAILABLE') ? 'O que precisa ser corrigido: o opa nas pastas informadas, ou a política do domínio' : 'O que precisa ser corrigido: a política do domínio, que precisa aceitar workflow.plan@1']
  }
  return [`A sawe não deu o plano: ${told.map(code).join(', ')}`]
}

/** One reason of a plan, with what it is about. */
function because(one) {
  if (one.code === 'guard_unproven') return `${word('plan', one.code)}: ${needs(one.fact, one.expected, one.observed)}`
  const about = [
    ...(one.fact ? [word('fact', one.fact)] : []), ...(one.action ? [word('action', one.action)] : []),
    ...(Array.isArray(one.because) ? one.because.map((why) => word('reason', why)) : []), ...(Array.isArray(one.gaps) ? one.gaps.map(String) : []),
    ...['source', 'operation', 'path'].filter((name) => typeof one[name] === 'string').map((name) => one[name]),
    ...(one.code === 'limit_reached' ? [`${one.max_depth} passos, ${one.max_states} estados`] : [])]
  return `${word('plan', one.code)}${about.length ? `: ${about.join(', ')}` : ''}`
}

/** What a person asked to foresee, apart from what there is: `plan`, the last one that came, and what was `wrong` if a later one did not. `last`: the context in sight. */
export const foreseen = (given, last, now = Date.now()) => block('', predicted(given ?? {}, last, now)).items
function predicted({ plan: kept = null, wrong = null }, last, now) {
  const failed = wrong?.kind === 'unasked' ? [{ text: `${UNASKED[wrong.why] ?? 'O plano não pôde ser pedido'}. Nada foi consultado`, warning: true }] : wrong ? [{ text: `O último pedido de plano, das ${time(wrong.at)}, não deu certo. Isso não é um erro do trabalho`, warning: true }, ...unplanned(wrong)] : []
  if (!kept) return [...failed, 'O plano só é lido quando você pede, e é uma consulta nova, separada do que está acima']
  const { plan, at } = kept, other = apartFrom(kept, last), { status } = plan, told = age(at, now), goal = plan.goal?.name
  const steps = Array.isArray(plan.steps) ? plan.steps : []
  return [
    ...failed,
    { text: `${kept.pr ? `Plano da PR #${kept.pr}` : 'Plano'}: ${told.text.toLowerCase()}. ${revision(plan.snapshot)}`, old: told.old },
    ...(other.length || wrong ? [{ text: `Este plano é de outra leitura${other.length ? `: ${other.join('; ')}` : ''}. Leia-o de novo antes de usá-lo`, warning: true, old: true }] : []),
    { text: `Resultado: ${word('status', status)}`, strong: true },
    ...(goal ? [`Objetivo: ${word('goal', goal)}`] : []),
    ...(Array.isArray(plan.reasons) ? plan.reasons : []).map((one) => `Por quê: ${because(one)}`),
    ...(status === 'plan_found' ? [steps.length ? 'Todo passo é uma previsão, também o primeiro. Só Ações fala de agora' : 'A resposta não traz os passos'] : []),
    ...steps.map((one, n) => ({
      text: `Passo previsto ${n + 1}: ${word('action', one.action)}`,
      list: [`Etapa: ${word('stage', one.stage)}`, `Capacidade: ${one.capability ?? 'nenhuma declarada'}`, ...(one.human_only === true ? ['É de uma pessoa'] : []),
        one.predicted_only === false ? 'Não depende de outro passo deste plano' : one.predicted_only === true
          ? `Depende do que só este plano prevê${Array.isArray(one.relies_on_predicted) ? `: ${one.relies_on_predicted.map((fact) => word('fact', fact)).join(', ')}` : ''}`
          : 'A resposta não diz se depende de outro passo'] })),
  ]
}
/** What is kept of an answer about a plan, after the one of before: a failure takes nothing away. */
export const planned = (before, found) => (planOf(found) ? { plan: { at: found.at, plan: planOf(found), pr: found.pr ?? null }, wrong: null } : { plan: before?.plan ?? null, wrong: found })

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
    ...open.map((one) => finding(one, named)),
    ...(whole ? (open.length ? [] : ['Nenhum']) : [`${open.length ? 'Pode haver outros' : none}: ${why}`]),
  ])
}
function settled(given, named) {
  const items = (Array.isArray(given?.items) ? given.items : []).filter((one) => SETTLED.includes(one.state))
  return items.length ? [block(`Achados resolvidos ou que não impedem (${items.length})`, items.map((one) => finding(one, named)))] : []
}

function finding(one, named) {
  const name = named(one.key ?? one.id ?? 'sem nome'), blocks = (value) => `impede: ${isNone(value) ? NONE : yes(value)}`
  const declares = (items, show) => (Array.isArray(items) ? items.length ? items.map(show) : ['a lista veio vazia'] : [NONE])
  return { text: [name, one.severity, code(one.state ?? 'unknown')].filter(Boolean).join(', '), ...from(one), detail: detail(`finding ${one.key ?? one.id}`, `Detalhes de ${name}`, [
    said('Estado calculado', one.state, code), said('Por quê', one.why, code), said('Gravidade', one.severity), said('Impede', one.blocking, yes),
    said('Levantado por', one.origin), said('Avaliado por último por', one.by), said('Revisão avaliada', one.about, short),
    { text: 'O que cada parecer declarou', list: declares(one.declared, (said) => `${said.by ?? 'parecer não informado'}: ${isNone(said.status) ? NONE : word('declared', said.status)}, ${blocks(said.blocking)}`) },
    { text: 'Correções que respondem a ele', list: declares(one.answers, (said) => `${said.by ?? 'relato não informado'}: ${isNone(said.proposal) ? NONE : word('declared', said.proposal)}`) },
    ...(one.divergent === true ? ['O que foi declarado é diferente do que foi calculado'] : [])]) }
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
    detail: detail(`detail ${one.id}`, `Detalhes de ${one.id}`, [...operation(one), ...superseding(one), ...sinceThen(one), ...asking(one.id, view)]),
    operation: one.id,
  }))
  if (out) items.push({ text: `${out === 1 ? 'Mais 1 terminada, que' : `Mais ${out} terminadas, que`} a resposta deixou de fora por tamanho`, list: Array.isArray(apart) ? apart.map((id) => ({ absent: String(id) })) : [] })
  return block(`Operações (${given.items.length + (Number(out) || 0)})`, items.length ? items : ['Nenhuma operação registrada para este trabalho'])
}

function asking(id, view) {
  const text = copied(id) && command('workflow.operation@1', id, { profile: view.association?.profile, folders: view.folders })
  return [...(text ? [ONLY_READS] : []), offered('Comando desta operação', text)]
}
/** Asked, launched and observed side by side. */
const beside = (label, one) => {
  const { requested, launched, observed } = one ?? {}
  return `${label}: ${[said('pedido', requested), said('lançado', launched), said('observado', observed)].join('; ')}`
}
/** What is recorded of an operation. Each dimension has its own line, and none of them says anything of another. */
function operation(one) {
  const recorded = one.recorded ?? {}, acts = one.acts_as ?? {} // null is not informed, as what is not there
  return [
    said('O que foi pedido', one.purpose, code), said('Capacidade', one.capability), said('Papel', one.role, by('role')), said('Relatos esperados', one.expects, by('type')), said('Partiu da revisão', one.started_from, short),
    beside('Modelo', one.model), beside('Agente', one.runtime),
    ...(one.runtime?.session_read_as ? [`A sessão foi lida como de ${one.runtime.session_read_as}. Isso não prova que agente rodou`] : []),
    `Perfil do agente: ${[said('esperado', acts.expected), said('observado', acts.observed), said('resultado', acts.status, by('agent'))].join('; ')}`,
    said('Estado registrado', one.recorded_state, code), said('Worker', recorded.worker, by('worker')),
    `O que o worker alegou: ${isNone(recorded.claimed) ? NONE : `${word('claimed', recorded.claimed)}. É uma alegação, e não uma prova`}`,
    said('Entrega', recorded.delivery, by('delivery')), said('Objetivo', recorded.objective, by('objective')), said('Conformidade', recorded.compliance, by('compliance')),
    ...(one.recorded_state === 'failed' || recorded.claimed === 'failed' ? ['Motivo da falha: motivo não informado'] : []),
  ]
}
/** What only a context calculates. */
const superseding = (one) => [
  ...(one.superseded_by ? [`Superada por ${one.superseded_by}`] : []),
  ...(Array.isArray(one.not_superseded_by) ? one.not_superseded_by : []).map(({ operation, why }) => `Não é superada por ${operation ?? 'uma operação não informada'}: ${isNone(why) ? 'motivo não informado' : code(why)}`),
  ...(one.superseded_by || one.not_superseded_by?.length ? [] : ['Superação: não informada'])]
const sinceThen = (one) => [
  { text: 'Publicado pelo mesmo papel depois do início. Isso não diz que foi esta operação que entregou', list: Array.isArray(one.published_since)
    ? one.published_since.length ? one.published_since.map(({ ref, type }) => `${ref ?? 'sem referência'}: ${isNone(type) ? 'tipo não informado' : word('type', type)}`) : ['nada, na resposta'] : [NONE] },
  ...(one.observed_now ? [`Observado agora: ${code(one.observed_now.answer ?? 'unknown')}; ${said('execução', one.observed_now.liveness, code)}; ${said('o worker alega', one.observed_now.claimed, by('claimed'))}`] : ['Observado agora: não informado'])]

/** Whether the record of an operation is of the work in sight. Another number is of it only if the context says which issue or PR it is. */
function isOfWork(record, view, result) {
  const { target, profile } = view.association, repository = /^(.+)#\d+$/.exec(target)?.[1]
  const here = ['issue', 'pr'].map((one) => result.work?.[one]?.number).filter((one) => one !== undefined).map((one) => `${repository}#${one}`)
  return record.profile === profile && (!result.domain || record.domain === result.domain)
    && (record.target === target || (!isNone(record.unit_id) && record.unit_id === result.work_unit) || (repository !== undefined && here.includes(record.target)))
}
/**
 * One operation that the answer left out, as the journal has it: `{ items }`, or `{ wrong }` if there is nothing to open. What only a context
 * calculates was not read here, and nothing takes its place.
 */
export function leftOut(found, id, view) {
  if (found.kind !== 'answer') return { wrong: `${id} não foi aberta: a consulta à operação não terminou` }
  if (found.answer.status !== 'ok') return { wrong: `${id} não foi aberta: ${codes(found.answer).map(code).join(', ') || code(found.answer.status)}` }
  const record = found.answer.result, result = view.last?.answer.result ?? {}
  if (record.operation_id !== id) return { wrong: `${id} não foi aberta: a resposta é de outra operação` }
  if (!isOfWork(record, view, result)) return { wrong: `${id} não foi aberta: ela é de outro trabalho, ou não se sabe de qual` }
  const asked = record.expectation ?? {}, seen = record.observation ?? null, of = (name) => (seen ? seen[name]?.status : 'not_observed')
  const ran = asked.execution ?? {}, session = seen?.session ?? {}
  const one = {
    purpose: asked.purpose, capability: record.capability, role: asked.role, expects: asked.reports, started_from: asked.snapshot?.head, recorded_state: record.state,
    model: { ...ran.model, observed: session.models }, runtime: { ...ran.runtime, observed: null },
    acts_as: { expected: asked.profiles, observed: session.profiles, status: seen ? seen.compatibility?.status : 'not_observed' },
    recorded: { worker: of('worker'), claimed: seen?.worker?.claimed, delivery: of('delivery'), objective: of('objective'), compliance: of('compliance') } }
  return { items: block('', [`O que o journal gravou, lido às ${time(found.at)}`, ...operation(one), 'Superação: não lida aqui', 'Publicações depois do início: não lidas aqui', 'Observado agora: não lido aqui',
    { text: 'Eventos', list: events(found).slice(1) }, ...asking(id, view)]).items }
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
  if (found.id === 'E-05') return choices(found, view)
  if (found.id === 'E-07') {
    return [block('Trabalhos pendentes deste perfil', found.failed ? ['Não foi possível ler as sugestões', ...found.codes.map(code)]
      : found.targets.length ? found.targets.map((one) => ({ button: `Associar ${one}`, choose: { profile: view.association.profile, target: one } }))
        : nothing(found.diagnosis, view, 'deste perfil'))]
  }
  if (found.result) return work(found.result, view, found)
  const [title, items] = ERRORS[found.id](found, view)
  const wrong = block(title, items, { warning: true })
  if (!KEEPS.has(found.id) || !view.last) return [wrong]
  return [wrong, ...old(view)]
}

const kept = (view) => work(view.last.answer.result, view, view.last)
/** The reading that is kept, with a mark if it is old or if a later one failed. */
export const saved = (view, now = Date.now()) => (!view.last ? [] : view.retry || age(view.last.at, now).old ? old(view) : kept(view))

export const old = (view) => [
  block(`Leitura velha, das ${time(view.last.at)}`, ['O que segue é da última leitura que deu certo, e pode ter mudado.'], { warning: true }),
  ...kept(view)]

/** The words by which the list is in order, and by which it is filtered. */
export const GROUP = { person: 'A resolver por uma pessoa', action: 'Recomendação', stage: 'Etapa que falta', waiting: 'Espera', unknown: 'Não se sabe ou não lido', terminal: 'Acabou' }
const WRONG = { 'E-06': 'o perfil não reconhece o painel', 'E-11': 'uma fonte necessária não foi lida', 'E-12': 'uma fonte não foi lida, e a leitura inteira de antes continua aqui' }
const number = (one) => one ?? 'não se sabe'
const whyWrong = (wrong) => (wrong ? [...(WRONG[wrong.id] ? [WRONG[wrong.id]] : []), ...wrong.codes.map(code), ...(WRONG[wrong.id] || wrong.codes.length ? [] : [code(wrong.id)])] : [])

/** One work of the list, in short. `later`: a signal waits for the time in which it may be asked again. */
export function inShort(one, { reading = false, later = null, cut = false } = {}, now = Date.now()) {
  const { brief, last, wrong, retry } = one, group = groupOf(one)
  const codes = whyWrong(wrong)
  return [
    ...(group === 'person' ? [{ text: GROUP.person, strong: true }] : []),
    { text: brief ? step(brief.next, brief.kind) : 'Ainda não lido', strong: true },
    ...(brief ? [
      ...(brief.next === null && brief.why ? [{ text: `Por quê: ${code(brief.why)}` }] : []),
      ...(brief.issue ? [{ text: `A issue #${brief.issue} continua aberta`, warning: true }] : []),
      { text: `Impedimentos: ${number(brief.impediments)}. Decisões de uma pessoa: ${
        brief.decisions?.length ? `${brief.decisions.length} (${[...new Set(brief.decisions)].map((what) => SAID[what] ?? what).join('; ')})` : number(brief.decisions && 0)}.` },
      { text: `Operações em andamento: ${number(brief.operations)}. De resultado incerto: ${number(brief.uncertain)}. Terminadas sem prova do efeito: ${number(brief.unproven)}.` },
      ...(brief.journal ? [] : [{ text: 'Não há journal nesta pasta de estado. Confira se é a de quem coordena.', warning: true }]),
      ...brief.unread.map(([name, status]) => ({ text: `Fonte ${source(name)}: ${code(status)}`, warning: true })),
      { text: age(last.at, now, stateOf(one, now) === 'old').text, old: stateOf(one, now) === 'old' }] : []),
    ...(wrong ? [{ text: `A última consulta não serviu: ${codes.join(', ')}`, warning: true }] : []),
    ...(retry && Date.parse(retry) > now ? [{ text: waiting(retry, later !== null, 'Atualizar todos') }] : []),
    ...(cut ? [{ text: 'A consulta foi interrompida duas vezes por outro painel. Atualizar todos tenta de novo.', warning: true }] : []),
    ...(reading ? [{ text: 'Consultando, ou esperando a vez…' }] : []),
  ]
}

// What changed. In the summary, which is also read aloud, there is only which kinds of change there are.
const CHANGED = { over: 'fim do trabalho', next: 'próximo passo', decision: 'decisão', finding: 'estado de um achado', listed: 'achado que não estava na lista', operation: 'estado gravado de uma operação', snapshot: 'revisão' }
const COUNTED = (count) => (count === 1 ? '1 mudança' : `${count} mudanças`)
// A recorded state says neither that it worked nor that it is over.
const recorded = (state) => (state === 'worker_completed' ? `falta a prova do efeito (${state})` : code(state))
const whose = ({ key, origin }) => `${name(key)}${origin ? `, de ${origin}` : ''}`
const when = (at, now) => (new Date(at).toDateString() === new Date(now).toDateString() ? time(at) : new Date(at).toLocaleString('pt-BR'))
const stepped = ({ next, kind }) => step(next, kind)
const WORDS = {
  over: (one) => `${one.after.kind === 'terminal' ? 'O trabalho acabou' : 'O trabalho não está mais acabado'}. Antes: ${stepped(one.before)}. Agora: ${stepped(one.after)}`,
  next: (one) => `O próximo passo é outro. Antes: ${stepped(one.before)}. Agora: ${stepped(one.after)}${one.person ? '. Há algo a resolver por uma pessoa' : ''}`,
  decision: (one) => `Decisão ${code(one.decision)}${one.finding ? `, ${name(one.finding)}` : ''}. Antes: ${one.before ? 'podia' : 'não podia'} ser tomada (ready: ${one.before}). Agora: ${one.after ? 'pode' : 'não pode'} ser tomada (ready: ${one.after})`,
  finding: (one) => `Achado ${whose(one)}. Antes: ${code(one.before)}. Agora: ${code(one.after)}`,
  listed: (one) => `Achado ${whose(one)}. Antes: não estava na lista. Agora: ${code(one.after)}`,
  operation: (one) => `Estado gravado de ${one.id}. Antes: ${recorded(one.before)}. Agora: ${recorded(one.after)}`,
  snapshot: (one) => `A revisão é outra. ${Object.keys(one.after).map((part) => `${part === 'head' ? 'HEAD' : part}, antes: ${short(one.before[part])}, agora: ${short(one.after[part])}`).join('. ')}`,
}
const ONE = { decision: (one) => `a decisão ${code(one.decision)}${one.finding ? `, ${name(one.finding)}` : ''}`, finding: (one) => `o achado ${whose(one)}`, operation: (one) => `o estado gravado de ${one.id}` }
const APART = {
  twice: (one) => `${ONE[one.of](one)}, porque em uma das leituras há mais de um item com o mesmo nome`,
  decision: (one) => `se a decisão ${code(one.decision)}${one.finding ? `, ${name(one.finding)},` : ''} pode ser tomada, porque em uma das leituras não se sabe`,
  findings: () => 'os achados, porque uma das leituras não os trouxe por inteiro',
  finding: (one) => `${ONE.finding(one)}, porque em uma das leituras falta o estado dele`,
  listed: (one) => `se ${one.count === 1 ? '1 achado é novo' : `${one.count} achados são novos`}, porque a lista de antes não era completa`,
  operations: () => 'as operações, porque em uma das leituras o journal não foi lido, ou elas não vieram',
  operation: (one) => `${ONE.operation(one)}, porque ele falta em uma das leituras`,
  snapshot: () => 'a revisão, porque em uma das leituras ela não é conhecida',
}
/** What is told of a comparison: in short, and item by item. Null if there is none. */
export function changes(news, now = Date.now()) {
  if (!news) return null
  const { items, apart, unfit } = news, one = news.from === news.id // a reading is not compared with itself
  return {
    summary: items.length ? `${COUNTED(items.length)}: ${[...new Set(items.map(({ kind }) => CHANGED[kind]))].join(', ')}` : one ? 'Ainda não há outra leitura para comparar' : 'Nenhuma mudança no que foi comparado',
    items: block('', [
      ...items.map((one) => ({ text: WORDS[one.kind](one), ...(one.quote ? { quote: one.quote } : {}) })),
      `Compara com a leitura das ${when(news.since, now)}, ${news.marked ? 'que você marcou como vista' : 'a primeira que serviu desde que o painel começou a guardar este trabalho'}`,
      ...(one ? [] : [`Até a leitura das ${when(news.at, now)}`]),
      ...(one ? [] : apart).map((one) => `Não deu para comparar ${APART[one.kind](one)}`),
      ...(unfit ? [{ text: `A leitura das ${when(unfit.at, now)} não serviu para comparar: ${whyWrong(unfit).join(', ')}`, warning: true }] : [])]).items }
}
/** What one work of the list says of it. */
export const changed = (news) => (news?.items.length ? `${COUNTED(news.items.length)} desde a leitura das ${when(news.since, Date.now())}` : '')
export const changedIn = (count) => `${count === 1 ? '1 trabalho mudou' : `${count} trabalhos mudaram`} desde a leitura que você viu`

/** How much of the list is of now, before anything else. */
export function covered(works, now = Date.now()) {
  const { all, now: read, old, unread, part } = coverage(works, now)
  return `Lidos agora ${read} de ${all}. Velhos: ${old}. Não lidos: ${unread}.${part ? ` Lidos em parte: ${part}.` : ''}${
    isNothing(works, now) ? ` Nada pendente no que o SAWE leu ${all === 1 ? 'deste trabalho' : `destes ${all} trabalhos`}.` : ''}`
}

/** The events of one operation. */
export function events(found) {
  if (found.kind !== 'answer') return ['A consulta à operação não terminou']
  if (found.answer.status !== 'ok') return codes(found.answer).map(code)
  const { result } = found.answer
  return [`Estado: ${code(result.state)}`, ...(Array.isArray(result.events) ? result.events : []).map((one) => `${new Date(one.at * 1000).toLocaleString('pt-BR')}: ${code(one.kind)}${
    one.by?.consumer ? `, por ${one.by.consumer}` : ''}`), ...(Array.isArray(result.events) ? [] : ['A resposta não traz os eventos'])]
}
