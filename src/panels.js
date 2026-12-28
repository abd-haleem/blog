// Dialogs, the two mini-games and the skills list.
const $ = s => document.querySelector(s)
export function initPanels(collected) {
  document.querySelectorAll('dialog').forEach(d => {
    const h = d.querySelector('h2'); h.id = d.id + '-t'; d.setAttribute('aria-labelledby', h.id)
    const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Close'); x.onclick = () => d.close(); d.append(x)
    d.addEventListener('click', e => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close() })
  })
  const skillsHtml = [...document.querySelectorAll('#skills p')].map(p => [p, p.textContent.split(', ')])
  document.querySelectorAll('[data-open]').forEach(b => (b.onclick = () => {
    const id = b.dataset.open
    if (id === 'd-skills') skillsHtml.forEach(([p, l]) => p.replaceChildren(...l.flatMap((s, i) => { const e = document.createElement(collected.has(s) ? 'mark' : 'span'); e.textContent = s; return i ? [', ', e] : [e] })))
    if (id === 'd-bga') chip()
    if (id === 'd-triage') { turn = right = 0; ask() }
    document.getElementById(id).showModal()
  }))
  $('#print').onclick = () => print()

  // solder inspection
  let t0, found, wrong
  function chip() {
    const bad = new Map(), kinds = ['void', 'small', 'bridge']
    while (bad.size < 5) bad.set(Math.floor(Math.random() * 64), kinds[bad.size % 3])
    found = wrong = 0; t0 = performance.now(); $('#bgaMsg').textContent = '0 of 5 found'
    $('#bga').replaceChildren(...Array.from({ length: 64 }, (_, i) => {
      const b = document.createElement('button'), k = bad.get(i); if (k) b.className = k
      b.setAttribute('aria-label', `Row ${(i >> 3) + 1}, column ${(i % 8) + 1}: ${{ void: 'pale spot in the middle', small: 'undersized', bridge: 'stretched wide' }[k] || 'round and even'}`); b.append(document.createElement('i'))
      b.onclick = () => {
        if (b.classList.contains('hit') || b.classList.contains('miss') || found === 5) return
        k ? (found++, b.classList.add('hit')) : (wrong++, b.classList.add('miss'))
        $('#bgaMsg').textContent = found < 5 ? `${found} of 5 found${wrong ? `, ${wrong} good ${wrong > 1 ? 'joints' : 'joint'} rejected` : ''}` : `Done in ${((performance.now() - t0) / 1000).toFixed(1)} seconds with ${wrong || 'no'} false ${wrong === 1 ? 'reject' : 'rejects'}. The system I built does this on a production line.`
      }
      return b
    }))
  }
  $('#bgaNew').onclick = chip

  // agent or human
  const q = [
    ['“What time does class finish on Friday?”', 'ai', 'A simple fact. The agent can answer straight away.'],
    ['“My son has been crying every morning before school. Is something wrong?”', 'human', 'A worried parent needs a person.'],
    ['“Can we come and see the school next Tuesday?”', 'human', 'Tour bookings go to a teacher to schedule.'],
    ['“Which documents do I need to register?”', 'ai', 'It’s the same answer every time, so the agent can send it.'],
  ]
  let turn = 0, right = 0
  const picks = document.querySelectorAll('[data-pick]')
  const ask = () => { $('#msg').textContent = q[turn][0]; $('#triMsg').textContent = `Message ${turn + 1} of ${q.length}`; picks.forEach(p => (p.hidden = false)) }
  picks.forEach(p => (p.onclick = () => {
    const [, a, why] = q[turn], ok = p.dataset.pick === a; right += ok; turn++
    const last = `${ok ? 'Yes.' : 'Not this one.'} ${why}`
    if (turn < q.length) { ask(); $('#triMsg').textContent = `${last} Message ${turn + 1} of ${q.length}.` }
    else { $('#msg').textContent = `You routed ${right} of ${q.length} correctly.`; $('#triMsg').textContent = last; picks.forEach(p => (p.hidden = true)) }
  }))
}
