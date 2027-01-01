// What to say of each situation, in Portuguese, as blocks of text. Presentation only: no rule of the process is here, a code without a
// phrase is shown as it came, and what the answer does not say is said to be unknown.
import { checksOf, codes, failure, KEEPS, NO_JOURNAL, noJournalIn, OLD_MS, unread } from './flow.js'
import { coverage, groupOf, isNothing, stateOf } from './list.js'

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
  // what the panel itself found
  'E-02': 'a sawe não pôde ser iniciada',
  'E-03': 'a sawe não respondeu a tempo',
  'E-04': 'a sawe respondeu algo que não é do contrato',
  invalid_params: 'o nome não serve',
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
  not_found: 'não encontrado',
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

function work(result, view, doctor) {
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
  if (found.id === 'E-05') return choices(found, view)
  if (found.id === 'E-07') {
    return [block('Trabalhos pendentes deste perfil', found.failed ? ['Não foi possível ler as sugestões', ...found.codes.map(code)]
      : found.targets.length ? found.targets.map((one) => ({ button: `Associar ${one}`, choose: { profile: view.association.profile, target: one } }))
        : nothing(found.diagnosis, view, 'deste perfil'))]
  }
  if (found.result) return work(found.result, view, found.doctor)
  const [title, items] = ERRORS[found.id](found, view)
  const wrong = block(title, items, { warning: true })
  if (!KEEPS.has(found.id) || !view.last) return [wrong]
  return [wrong, ...old(view)]
}

/** The reading that is kept, with a mark if it is old or if a later one failed. */
export const saved = (view, now = Date.now()) => (!view.last ? [] : view.retry || age(view.last.at, now).old ? old(view) : work(view.last.answer.result, view))

export const old = (view) => [
  block(`Leitura velha, das ${time(view.last.at)}`, ['O que segue é da última leitura que deu certo, e pode ter mudado.'], { warning: true }),
  ...work(view.last.answer.result, view)]

/** The words by which the list is in order, and by which it is filtered. */
export const GROUP = { person: 'A resolver por uma pessoa', action: 'Recomendação', stage: 'Etapa que falta', waiting: 'Espera', unknown: 'Não se sabe ou não lido', terminal: 'Acabou' }
const WRONG = { 'E-06': 'o perfil não reconhece o painel', 'E-11': 'uma fonte necessária não foi lida', 'E-12': 'uma fonte não foi lida, e a leitura inteira de antes continua aqui' }
const number = (one) => one ?? 'não se sabe'

/** One work of the list, in short. `later`: a signal waits for the time in which it may be asked again. */
export function inShort(one, { reading = false, later = null, cut = false } = {}, now = Date.now()) {
  const { brief, last, wrong, retry } = one, group = groupOf(one)
  const codes = wrong ? [...(WRONG[wrong.id] ? [WRONG[wrong.id]] : []), ...wrong.codes.map(code), ...(WRONG[wrong.id] || wrong.codes.length ? [] : [code(wrong.id)])] : []
  return [
    ...(group === 'person' ? [{ text: GROUP.person, strong: true }] : []),
    { text: brief ? step(brief.next, brief.kind) : 'Ainda não lido', strong: true },
    ...(brief ? [
      ...(brief.next === null && brief.why ? [{ text: `Por quê: ${code(brief.why)}` }] : []),
      ...(brief.issue ? [{ text: `A issue #${brief.issue} continua aberta`, warning: true }] : []),
      { text: `Impedimentos: ${number(brief.impediments)}. Operações em andamento: ${number(brief.operations)}. Decisões de uma pessoa: ${
        brief.decisions?.length ? `${brief.decisions.length} (${[...new Set(brief.decisions)].map((what) => SAID[what] ?? what).join('; ')})` : number(brief.decisions && 0)}.` },
      ...(brief.journal ? [] : [{ text: 'Não há journal nesta pasta de estado. Confira se é a de quem coordena.', warning: true }]),
      ...brief.unread.map(([name, status]) => ({ text: `Fonte ${source(name)}: ${code(status)}`, warning: true })),
      { text: age(last.at, now, stateOf(one, now) === 'old').text, old: stateOf(one, now) === 'old' }] : []),
    ...(wrong ? [{ text: `A última consulta não serviu: ${codes.join(', ')}`, warning: true }] : []),
    ...(retry && Date.parse(retry) > now ? [{ text: waiting(retry, later !== null, 'Atualizar todos') }] : []),
    ...(cut ? [{ text: 'A consulta foi interrompida duas vezes por outro painel. Atualizar todos tenta de novo.', warning: true }] : []),
    ...(reading ? [{ text: 'Consultando, ou esperando a vez…' }] : []),
  ]
}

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
