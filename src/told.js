// What to say of each answer, in Portuguese. Presentation only: no rule of the process is here, and a code without a phrase is shown as it came.
const SAID = {
  NO_PROFILE: 'nenhum perfil foi informado',
  PROFILE_UNREADABLE: 'o perfil, ou o domínio dele, não pôde ser lido; confira o nome',
  UNKNOWN_CONSUMER: 'o perfil não declara o consumidor panel; acrescente-o em operations.consumers',
  CONSUMERS_INVALID: 'a lista de consumidores do perfil está errada; veja sawe doctor',
  ROLE_ACTIONS: 'o perfil é de antes da 1.4.0; actions passou para operations.consumers',
  UNKNOWN_CAPABILITY: 'o perfil não lista esta consulta para o consumidor panel, ou não foi reconhecido',
  POLICY_UNAVAILABLE: 'a política não pôde ser consultada; confira se o opa está nas pastas das ferramentas',
  REQUEST_FAILED: 'a consulta falhou; o trabalho pode não ser deste perfil',
  CHECK_FAILED: 'uma verificação falhou',
}
const KIND = {
  misconfigured: 'As pastas-base precisam ser caminhos completos. Corrija-as em Settings, no plugin SAWE.',
  absent: 'A sawe não foi encontrada. Informe o caminho completo dela em Settings, no plugin SAWE.',
  foreign: 'A sawe respondeu algo que não é do contrato. Confira se a versão é a 1.4.0 ou mais nova.',
  timeout: 'A sawe não respondeu a tempo, e a consulta foi encerrada.',
  cancelled: 'A consulta foi cancelada.',
}
const code = (one) => (SAID[one] ? `${one}: ${SAID[one]}` : one)
const codes = (answer) => [...(answer.reasons ?? []), ...(answer.error ? [answer.error] : [])].map((one) => code(String(one.code)))

/** The lines of a reading. The first one says what happened. */
export function lines(read, found) {
  if (found.kind !== 'answer') return [KIND[found.kind] ?? `Resposta desconhecida: ${found.kind}`]
  const { answer } = found
  if (read === 'doctor' && (answer.result ?? answer.details)?.checks) {
    const { checks } = answer.result ?? answer.details
    if (!checks.length) return ['Nenhuma verificação veio na resposta']
    return checks.map((one) => `${one.check}: ${one.ok === true ? 'funciona' : one.ok === false ? 'falhou' : 'desconhecido'}`)
  }
  if (answer.status !== 'ok') return [`Sem resposta (${answer.status})`, ...codes(answer)]
  const { result } = answer
  if (read === 'whoami') {
    return result.recognized ? [`Reconhecido como ${result.consumer}, no perfil ${result.profile}`] : ['Consumidor não reconhecido', code(String(result.why))]
  }
  const unread = Object.entries(result.sources ?? {}).filter(([, one]) => one.status === 'unavailable' || one.status === 'partial')
  // No journal is not an empty one: the folder may be the wrong one.
  const none = result.sources?.journal?.why === 'there is no journal yet'
  // Nor is one that could not be read: then the list is empty and its status is unknown.
  const known = !none && ['recorded', 'none_recorded'].includes(result.operations?.status) && Array.isArray(result.operations.items)
  return [
    ...(none ? [`Não há journal nesta pasta de estado: ${found.folders?.state ?? 'desconhecida'}. Confira se é a de quem coordena.`] : []),
    `Próximo: ${result.now?.next ?? 'desconhecido'} (${result.now?.next_kind ?? 'desconhecido'})`,
    `Operações: ${known ? result.operations.items.length : 'desconhecido'}`,
    `Lacunas: ${result.gaps ? result.gaps.length : 'desconhecido'}`,
    ...unread.map(([name, one]) => `Fonte ${name}: ${one.status === 'partial' ? 'lida em parte' : 'não lida'}`),
  ]
}
