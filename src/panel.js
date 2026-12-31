import { lines } from './told.js'

const at = (id) => document.getElementById(id)
const READS = [['whoami', 'Reconhecimento'], ['doctor', 'Diagnóstico'], ['context', 'Contexto']]
let asking = false

function show(title, read, found) {
  const list = document.createElement('ul')
  // Text only: an answer may have what somebody else wrote.
  for (const line of lines(read, found)) list.append(Object.assign(document.createElement('li'), { textContent: line }))
  const when = Object.assign(document.createElement('p'), { textContent: `Lido em ${new Date(found.at).toLocaleTimeString('pt-BR')}, em ${(found.ms / 1000).toFixed(1)} s` })
  const where = Object.assign(document.createElement('p'), { textContent: `Configuração em ${found.folders.config}; estado em ${found.folders.state}` })
  at('told').append(Object.assign(document.createElement('h2'), { textContent: title }), list, when, where)
}

at('ask').addEventListener('submit', async (event) => {
  event.preventDefault()
  if (asking) return
  asking = true
  at('go').setAttribute('aria-disabled', 'true') // and not disabled, which would take the focus from the button
  at('status').textContent = 'Consultando…'
  at('told').replaceChildren()
  const input = { profile: at('profile').value.trim(), target: at('target').value.trim() }
  let said = 'Consulta terminada.'
  for (const [read, title] of READS) {
    try {
      show(title, read, await orca.plugin.request('read', { read, ...input }, { timeoutMs: 120_000 }))
    } catch (error) {
      said = `${title}: a consulta falhou (${error.code ?? 'desconhecido'}).`
      break
    }
  }
  at('status').textContent = said
  at('go').removeAttribute('aria-disabled')
  asking = false
})
