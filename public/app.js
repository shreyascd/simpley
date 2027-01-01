const $ = (id) => document.getElementById(id)
const icon = (name) => '<i data-lucide="' + name + '"></i>'
const icons = () => lucide.createIcons()
const escapeHtml = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')
const player = $('player')
let p,
  busy = false,
  dirty = false,
  timer
const path = () => '/p/' + p.id
const clock = (t) =>
  [Math.floor(t / 60), Math.floor(t % 60)]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    body,
    headers:
      typeof body === 'string' ? { 'Content-Type': 'application/json' } : {},
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error || 'Unable to open project')
  return data
}
function notice(message) {
  clearTimeout(timer)
  $('toast').textContent = message
  $('toast').hidden = false
  timer = setTimeout(() => ($('toast').hidden = true), 5500)
}
function status(message) {
  $('status').textContent = message
  $('status').hidden = !message
}
async function work(task) {
  if (busy) return
  busy = true
  $('modal').close()
  document.querySelectorAll('header,main').forEach((el) => (el.inert = true))
  try {
    await task()
  } catch (err) {
    notice(err.message)
    if (p) await load(p.id, false)
  } finally {
    busy = false
    document.querySelectorAll('header,main').forEach((el) => (el.inert = false))
  }
}
function dialog(title, html) {
  $('heading').textContent = title
  $('body').innerHTML = html
  icons()
  $('modal').showModal()
}
$('close').onclick = () => $('modal').close()
async function load(id, auto = true) {
  p = await api('/p/' + id)
  dirty = false
  draw()
  if (auto && !p.ready && p.scenes.length) {
    const project = p
    api(path() + '/render', 'POST')
      .then((result) => {
        if (project === p && !busy && !dirty && result.updated === p.updated) {
          p.ready = true
          draw()
        }
      })
      .catch((err) => notice(err.message))
  }
}
async function save(makePlan = false) {
  p = await api(
    path() + '/save' + (makePlan ? '?plan=1' : ''),
    'POST',
    JSON.stringify(p),
  )
  dirty = false
}
async function movie() {
  if (!p.scenes.length) return
  if (!p.ready) {
    status('Rendering your video…')
    const result = await api(path() + '/render', 'POST')
    if (result.updated !== p.updated) return load(p.id)
    p.ready = true
  }
  draw()
}
function draw() {
  $('name').textContent = p.name
  $('prompt').value = p.prompt
  $('ratio').value = p.ratio
  $('duration').value = p.duration
  $('files').innerHTML = p.assets
    .map(
      (a) =>
        '<button title="Remove media"><span>' +
        escapeHtml(a.name) +
        '</span>' +
        icon('x') +
        '</button>',
    )
    .join('')
  Array.from($('files').children).forEach(
    (btn, i) =>
      (btn.onclick = () =>
        work(async () => {
          if (dirty) await save()
          p = await api(path() + '/asset/' + p.assets[i].id, 'DELETE')
          draw()
        })),
  )
  styles()
  $('details').textContent = p.ratio + '   ·   24 fps'
  $('count').textContent = p.scenes.length
  $('shots').innerHTML = p.scenes
    .map(
      (s, i) =>
        '<button class="shot" title="Edit scene ' +
        (i + 1) +
        '"><img alt="" src="' +
        (s.source
          ? path() + '/thumb/' + s.source
          : '/art/' + p.style + '/' + i) +
        '"><span>' +
        String(i + 1).padStart(2, '0') +
        '</span><strong>' +
        escapeHtml(s.title) +
        '</strong><span>' +
        s.seconds +
        's</span></button>',
    )
    .join('')
  Array.from($('shots').children).forEach(
    (btn, i) => (btn.onclick = () => editScene(i)),
  )
  $('total').textContent = clock(p.scenes.reduce((n, s) => n + s.seconds, 0))
  player.pause()
  player.removeAttribute('poster')
  const demo =
    p.scenes[0]?.title === 'Beyond' &&
    !p.scenes[0]?.source &&
    p.scenes[0]?.subtitle === 'A cinematic journey' &&
    p.style === 'Cinematic' &&
    p.ratio === '16:9'
  if (demo) player.poster = '/art/Cinematic/0?demo=1'
  if (p.ready) {
    player.src = path() + '/movie/' + p.updated
    status('')
  } else {
    player.removeAttribute('src')
    player.load()

    status(
      demo
        ? ''
        : p.scenes.length
          ? 'Play to render the saved scenes.'
          : 'Add media or a prompt, or generate a sample video.',
    )
  }
  $('center').hidden = !p.ready
  $('export').disabled = !p.scenes.length
  updateTime()
  controls()
}
function styles() {
  $('styles').innerHTML = ['Cinematic', 'Bold', 'Minimal']
    .map(
      (s, i) =>
        '<button class="' +
        (s === p.style ? 'selected' : '') +
        '"><img alt="" src="/art/' +
        s +
        '/' +
        i +
        '"><span>' +
        s +
        '</span>' +
        (s === p.style ? icon('check') : '') +
        '</button>',
    )
    .join('')
  for (const btn of $('styles').children)
    btn.onclick = () => {
      p.style = btn.textContent
      dirty = true
      styles()
    }
  icons()
}
for (const key of ['prompt', 'duration', 'ratio'])
  $(key).oninput = (e) => {
    p[key] = key === 'duration' ? Number(e.target.value) : e.target.value
    dirty = true
  }
for (const [kind, label, symbol, accept] of [
  ['video', 'Clips', 'clapperboard', 'video'],
  ['photo', 'Photos', 'image', 'image'],
  ['audio', 'Audio', 'audio-lines', 'audio'],
  ['reference', 'Reference', 'film', 'video'],
]) {
  const btn = document.createElement('button'),
    input = document.createElement('input')
  input.type = 'file'
  input.accept =
    accept === 'image' ? 'image/jpeg,image/png,image/webp' : accept + '/*'
  input.multiple = ['video', 'photo'].includes(kind)
  btn.innerHTML = icon(symbol) + label
  btn.title =
    kind === 'reference'
      ? 'Style reference for a connected AI'
      : kind === 'audio'
        ? 'Choose one soundtrack'
        : 'Choose ' + label.toLowerCase()
  const upload = (files) =>
    work(async () => {
      if (dirty) await save()
      for (const file of Array.from(files).slice(0, input.multiple ? 20 : 1)) {
        status('Importing ' + file.name + '…')
        const body = new FormData()
        body.append('file', file)
        p = await api(path() + '/upload/' + kind, 'POST', body)
        draw()
      }
      input.value = ''
    })
  input.onchange = () => upload(input.files)
  btn.onclick = () => input.click()
  btn.ondragover = (e) => {
    e.preventDefault()
    btn.classList.add('over')
  }
  btn.ondragleave = () => btn.classList.remove('over')
  btn.ondrop = (e) => {
    e.preventDefault()
    btn.classList.remove('over')
    upload(e.dataTransfer.files)
  }
  $('media').append(btn)
}
$('save').onclick = () =>
  work(async () => {
    if (dirty) {
      await save()
      draw()
    }
    notice('Brief saved to this project')
  })
$('generate').onclick = () =>
  work(async () => {
    if (
      p.scenes.length &&
      !confirm(
        'Replace the current scenes with a local draft? Prompt sentences become titles.',
      )
    )
      return
    player.pause()
    await save(true)
    draw()
    await movie()
  })
function editScene(i) {
  const s = p.scenes[i] || {
    title: '',
    subtitle: '',
    source: null,
    trim: 0,
    seconds: 5,
  }
  dialog(
    p.scenes[i] ? 'Scene ' + (i + 1) : 'Add scene',
    '<label>Visual<select id="source"><option value="">Illustrated landscape</option>' +
      p.assets
        .filter((a) => ['photo', 'video'].includes(a.kind))
        .map(
          (a) =>
            '<option value="' + a.id + '">' + escapeHtml(a.name) + '</option>',
        )
        .join('') +
      '</select></label>' +
      ['title', 'subtitle', 'seconds', 'trim']
        .map(
          (k, j) =>
            '<label>' +
            [
              'Title',
              'Subtitle',
              'Duration in seconds (1–30)',
              'Clip start in seconds',
            ][j] +
            '<input id="' +
            k +
            '" type="' +
            (j < 2 ? 'text' : 'number') +
            '" maxlength="100" value="' +
            escapeHtml(s[k]) +
            '"></label>',
        )
        .join('') +
      '<div class="row"><button id="earlier">← Earlier</button><button id="later">Later →</button><button id="remove">Delete scene</button></div><button id="apply" class="primary">Save & render</button>',
  )
  $('source').value = s.source || ''
  $('earlier').disabled = !i || !p.scenes[i]
  $('later').disabled = i >= p.scenes.length - 1
  $('remove').disabled = !p.scenes[i]
  function change(delta) {
    const next = {
      source: $('source').value || null,
      title: $('title').value,
      subtitle: $('subtitle').value,
      seconds: Number($('seconds').value),
      trim: Number($('trim').value),
    }
    work(async () => {
      p.scenes.splice(i, 1)
      if (delta !== null) p.scenes.splice(i + delta, 0, next)
      await save()
      draw()
      await movie()
    })
  }
  $('apply').onclick = () => change(0)
  $('remove').onclick = () => change(null)
  $('earlier').onclick = () => change(-1)
  $('later').onclick = () => change(1)
}
$('add').onclick = () => editScene(p.scenes.length)
$('rename').onclick = () => {
  dialog(
    'Project name',
    '<input id="newName" maxlength="80"><button class="primary" id="apply">Save</button>',
  )
  $('newName').value = p.name
  $('apply').onclick = () =>
    work(async () => {
      p.name = $('newName').value
      await save()
      draw()
    })
}
$('fresh').onclick = () =>
  work(async () => {
    if (dirty) await save()
    await load((await api('/projects', 'POST')).id)
  })
$('projects').onclick = () =>
  work(async () => {
    if (dirty) {
      await save()
      draw()
    }
    const projects = await api('/projects')
    dialog(
      'Projects',
      projects
        .map(
          (a) =>
            '<button class="box">' +
            escapeHtml(a.name) +
            ' · ' +
            new Date(a.updated).toLocaleString() +
            '</button>',
        )
        .join(''),
    )
    Array.from($('body').children).forEach(
      (b, i) => (b.onclick = () => work(() => load(projects[i].id))),
    )
  })
$('connect').onclick = $('ai').onclick = () =>
  work(async () => {
    if (dirty) {
      await save()
      draw()
    }
    const { node, file } = await api('/setup')
    dialog(
      'Edit with AI',
      'Your brief is saved. Register Simpley once in your MCP client. For Codex, run this in your terminal.<pre id="command"></pre>Then ask your AI to do the following.<pre id="instruction"></pre><button class="primary" id="refresh">Load latest edit</button>',
    )
    $('command').textContent =
      'codex mcp add simpley -- "' + node + '" "' + file + '"'
    $('instruction').textContent =
      'Read Simpley project ' +
      p.id +
      '. Inspect relevant frames, follow my brief and use set_scenes to create an edit, then render_video.'
    $('refresh').onclick = () => work(() => load(p.id))
  })
function updateTime() {
  const t = player.currentTime || 0
  $('now').textContent = clock(t)
  $('seek').value = t / (player.duration || 1)
  let end = 0
  Array.from($('shots').children).forEach((btn, i) => {
    const start = end
    end += p.scenes[i].seconds
    btn.classList.toggle('current', t >= start && t < end)
  })
}
function controls() {
  $('play').innerHTML = icon(player.paused ? 'play' : 'pause')
  $('volume').innerHTML = icon(player.muted ? 'volume-x' : 'volume-2')
  $('center').hidden =
    !player.paused || (!p.ready && !player.hasAttribute('poster'))
  icons()
}
player.onplay = player.onpause = controls
player.ontimeupdate = updateTime
$('seek').oninput = (e) => {
  if (player.duration) player.currentTime = e.target.value * player.duration
}
$('restart').onclick = () => (player.currentTime = 0)
$('volume').onclick = () => {
  player.muted = !player.muted
  controls()
}
$('full').onclick = () => {
  player.controls = true
  player.requestFullscreen()
}
document.onfullscreenchange = () =>
  (player.controls = !!document.fullscreenElement)
$('play').onclick =
  $('center').onclick =
  player.onclick =
    () => {
      if (!player.paused) return player.pause()
      work(async () => {
        if (!p.scenes.length) throw Error('Generate a video first.')
        if (!p.ready) await movie()
        await player.play()
      })
    }
$('export').onclick = () =>
  work(async () => {
    await movie()
    const a = document.createElement('a')
    a.href = player.src
    a.download = p.name + '.mp4'
    a.click()
  })
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault()
    e.returnValue = true
  }
}
icons()
work(async () => load((await api('/projects'))[0].id))
