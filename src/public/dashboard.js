;(function () {
  var status = document.getElementById('dash-status')
  var login = document.getElementById('login')
  var panel = document.getElementById('panel')
  var picker = document.getElementById('guild')
  var settings = document.getElementById('settings')

  function api(path, patch) {
    var init = patch ? { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) } : {}
    return fetch('/api/dash' + path, init).then(function (res) {
      if (res.ok) return res.json()
      if (res.status === 401) signedOut('your session ended. log in again.')
      if (res.status === 400) return res.json().then(function (data) { throw new Error(data.error) })
      throw new Error(
        res.status === 429 ? 'too many changes. wait a minute.' : res.status === 404 ? 'you no longer manage this server.' : 'could not reach the bot.'
      )
    })
  }

  function signedOut(message) {
    status.textContent = message
    panel.hidden = true
    login.hidden = false
  }

  function show(values) {
    Array.prototype.forEach.call(settings.querySelectorAll('[name]'), function (el) {
      if (el.type === 'checkbox') el.checked = values[el.name]
      else el.value = values[el.name]
    })
    settings.disabled = false
  }

  var path = function () { return '/guilds/' + picker.value + '/settings' }

  function load() {
    var id = picker.value
    settings.disabled = true
    status.textContent = 'loading...'
    loadLogs()
    api(path())
      .then(function (values) {
        if (id !== picker.value) return
        show(values)
        status.textContent = ''
      })
      .catch(function (err) { if (!panel.hidden) status.textContent = err.message })
  }

  var logs = document.getElementById('logs')
  var logsPath = function (id) { return '/guilds/' + id + '/logs' }

  function showLogs(data) {
    logs.textContent = ''
    Object.keys(data.logs).forEach(function (key) {
      var label = document.createElement('label')
      var select = document.createElement('select')
      var current = data.logs[key]
      select.name = key
      var none = new Option(key === 'default' ? 'not set' : key === 'members' ? 'off' : 'use default', '')
      none.disabled = key === 'default'
      select.add(none)
      data.channels.forEach(function (c) { select.add(new Option('#' + c.name, c.id)) })
      if (current && !data.channels.some(function (c) { return c.id === current })) select.add(new Option('a channel you cannot see', current))
      select.value = current || ''
      label.append(key + ' ', select)
      logs.append(label)
    })
    logs.disabled = false
  }

  function loadLogs() {
    var id = picker.value
    logs.disabled = true
    logs.textContent = ''
    return api(logsPath(id))
      .then(function (data) { if (id === picker.value) showLogs(data) })
      .catch(function (err) { if (!panel.hidden) status.textContent = err.message })
  }

  logs.addEventListener('change', function (event) {
    var el = event.target
    logs.disabled = true
    picker.disabled = true
    status.textContent = 'saving...'
    api(logsPath(picker.value), { category: el.name, channelId: el.value || null })
      .then(function (data) {
        showLogs(data)
        status.textContent = 'saved.'
      })
      .catch(function (err) {
        if (panel.hidden) return
        status.textContent = 'not saved. ' + err.message
        return loadLogs()
      })
      .then(function () { picker.disabled = false })
  })

  settings.addEventListener('change', function (event) {
    var el = event.target
    var patch = {}
    patch[el.name] = el.type === 'checkbox' ? el.checked : el.value
    settings.disabled = true
    picker.disabled = true
    status.textContent = 'saving...'
    api(path(), patch)
      .then(function (values) {
        show(values)
        status.textContent = 'saved.'
      })
      .catch(function (err) {
        if (panel.hidden) return
        status.textContent = 'not saved. ' + err.message
        return api(path()).then(show).catch(function () {})
      })
      .then(function () { picker.disabled = false })
  })

  picker.addEventListener('change', load)

  document.getElementById('logout').addEventListener('click', function () {
    fetch('/auth/logout', { method: 'POST' }).then(function (res) {
      if (res.ok) signedOut('logged out.')
    })
  })

  fetch('/api/dash/guilds').then(function (res) {
    if (res.status === 401) {
      return signedOut(location.search === '?error=login' ? 'login failed. try again.' : 'log in to manage your servers.')
    }
    if (!res.ok) throw new Error()
    return res.json().then(function (data) {
      panel.hidden = false
      data.guilds.forEach(function (g) { picker.add(new Option(g.name, g.id)) })
      if (data.guilds.length) return load()
      picker.parentElement.hidden = settings.hidden = logs.hidden = logs.previousElementSibling.hidden = true
      status.textContent = 'no servers found where you have manage server and basileus is added.'
    })
  }).catch(function () { status.textContent = 'could not reach the bot. try again in a minute.' })
})()
