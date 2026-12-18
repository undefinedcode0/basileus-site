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
      if (res.status === 400 || res.status === 403) return res.json().then(function (data) { throw new Error(data.error) })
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
  var roles = {}
  var manages = function () { return roles[picker.value] === 'manager' }

  function applyRole() {
    document.querySelectorAll('[data-manager]').forEach(function (el) { el.hidden = !manages() })
    showTab()
  }

  function load() {
    var id = picker.value
    status.textContent = 'loading...'
    applyRole()
    loadLogs()
    loadCases(0)
    loadTranscripts()
    if (!manages()) {
      status.textContent = ''
      return
    }
    settings.disabled = true
    loadWords()
    loadAccess()
    api(path())
      .then(function (values) {
        if (id !== picker.value) return
        show(values)
        status.textContent = ''
      })
      .catch(function (err) { if (!panel.hidden) status.textContent = err.message })
  }

  var logs = document.getElementById('logs')
  var channelNames = {}
  var chan = function (id) { return channelNames[id] || 'channel ' + id }
  var logsPath = function (id) { return '/guilds/' + id + '/logs' }

  function showLogs(data) {
    data.channels.forEach(function (c) { channelNames[c.id] = '#' + c.name })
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

  var words = document.getElementById('words')
  var wordList = document.getElementById('wordlist')
  var wordInput = document.getElementById('wordinput')
  var wordLabel = document.getElementById('wordlabel')
  var wordsPath = function (id) { return '/guilds/' + id + '/words' }

  function showWords(data) {
    wordList.textContent = ''
    data.filters.forEach(function (f) {
      var row = document.createElement('p')
      var button = document.createElement('button')
      button.type = 'button'
      button.textContent = 'delete'
      button.onclick = function () { saveWords({ removeId: f.id }) }
      row.append('#' + f.id + ' ' + f.label + ': ' + f.text + ' ', button)
      wordList.append(row)
    })
    if (!data.filters.length) wordList.textContent = 'no words yet.'
    words.disabled = false
  }

  function loadWords() {
    var id = picker.value
    words.disabled = true
    wordList.textContent = ''
    return api(wordsPath(id))
      .then(function (data) { if (id === picker.value) showWords(data) })
      .catch(function (err) { if (!panel.hidden) status.textContent = err.message })
  }

  function saveWords(change) {
    words.disabled = true
    picker.disabled = true
    status.textContent = 'saving...'
    api(wordsPath(picker.value), change)
      .then(function (data) {
        showWords(data)
        wordInput.value = ''
        status.textContent = data.summary + '.'
      })
      .catch(function (err) {
        if (panel.hidden) return
        status.textContent = 'not saved. ' + err.message
        words.disabled = false
      })
      .then(function () { picker.disabled = false })
  }

  document.getElementById('wordadd').onclick = function () {
    saveWords({ add: wordInput.value, label: wordLabel.value })
  }
  document.getElementById('wordremove').onclick = function () { saveWords({ remove: wordInput.value }) }

  var accessField = document.getElementById('access')
  var accessList = document.getElementById('accesslist')
  var accessInput = document.getElementById('accessinput')
  var accessPath = function (id) { return '/guilds/' + id + '/access' }

  function showAccess(data) {
    accessList.textContent = data.users.length ? '' : 'nobody is listed.'
    data.users.forEach(function (u) {
      var row = document.createElement('p')
      var button = document.createElement('button')
      button.type = 'button'
      button.textContent = 'remove'
      button.onclick = function () { saveAccess({ remove: u.userId }) }
      row.append(u.username + ' (' + u.userId + '), added ' + new Date(u.at).toLocaleDateString() + ' ', button)
      accessList.append(row)
    })
    accessField.disabled = false
  }

  function loadAccess() {
    var id = picker.value
    accessField.disabled = true
    accessList.textContent = ''
    return api(accessPath(id))
      .then(function (data) { if (id === picker.value) showAccess(data) })
      .catch(function (err) { if (!panel.hidden) status.textContent = err.message })
  }

  function saveAccess(change) {
    accessField.disabled = true
    picker.disabled = true
    status.textContent = 'saving...'
    api(accessPath(picker.value), change)
      .then(function (data) {
        showAccess(data)
        accessInput.value = ''
        status.textContent = data.summary + '.'
      })
      .catch(function (err) {
        if (panel.hidden) return
        status.textContent = 'not saved. ' + err.message
        accessField.disabled = false
      })
      .then(function () { picker.disabled = false })
  }

  document.getElementById('accessadd').onclick = function () { saveAccess({ add: accessInput.value.trim() }) }

  var caseList = document.getElementById('caselist')
  var casePage = 0
  var byId = function (id) { return document.getElementById(id) }

  function loadCases(page) {
    var id = picker.value
    var query = new URLSearchParams({
      page: page,
      member: byId('casemember').value.trim(),
      moderator: byId('casemod').value.trim(),
      action: byId('caseaction').value,
      from: byId('casefrom').value,
      to: byId('caseto').value,
    })
    caseList.textContent = 'loading...'
    api('/guilds/' + id + '/cases?' + query)
      .then(function (data) {
        if (id !== picker.value) return
        casePage = page
        caseList.textContent = data.cases.length ? '' : 'no cases found.'
        data.cases.forEach(function (c) {
          var row = document.createElement('p')
          var when = c.at > 0 ? new Date(c.at).toLocaleString() : 'unknown date'
          row.textContent = '#' + c.number + ' ' + c.action + ', ' + when + ': ' + c.target + ' (' + c.targetId + ') by ' + c.moderator + '. ' + c.reason
          caseList.append(row)
        })
        byId('casepage').textContent = 'page ' + (page + 1) + ' of ' + data.pages
        byId('caseprev').disabled = page === 0
        byId('casenext').disabled = page + 1 >= data.pages
      })
      .catch(function (err) { if (id === picker.value) caseList.textContent = err.message })
  }

  byId('casesearch').onclick = function () { loadCases(0) }
  byId('caseprev').onclick = function () { loadCases(casePage - 1) }
  byId('casenext').onclick = function () { loadCases(casePage + 1) }

  var txList = document.getElementById('txlist')
  var txMessages = document.getElementById('txmessages')
  var txToggle = document.getElementById('txtoggle')
  var txMore = document.getElementById('txmore')
  var txOn = false

  function txPath(id) { return '/guilds/' + id + '/transcripts' }

  function showTranscripts(data) {
    txOn = data.enabled
    txToggle.textContent = txOn ? 'disable message log viewing' : 'enable message log viewing'
    txToggle.disabled = false
    txToggle.hidden = !manages()
    document.getElementById('txnote').hidden = txOn || manages()
    document.getElementById('txbody').hidden = !txOn
    txList.textContent = ''
    txMessages.textContent = ''
    txMore.hidden = true
    if (!txOn) return
    if (!data.transcripts.length) txList.textContent = 'no transcripts you can view.'
    data.transcripts.forEach(function (t) {
      var button = document.createElement('button')
      button.type = 'button'
      button.textContent = new Date(t.at).toLocaleString() + ', ' + t.count + ' messages, ' + chan(t.channelId)
      button.onclick = function () {
        txMessages.textContent = ''
        openTranscript(t.id, 0)
      }
      var row = document.createElement('p')
      row.append(button)
      txList.append(row)
    })
  }

  function loadTranscripts(change) {
    var id = picker.value
    txToggle.disabled = true
    api(txPath(id), change)
      .then(function (data) { if (id === picker.value) showTranscripts(data) })
      .catch(function (err) { if (id === picker.value) txList.textContent = err.message })
  }

  function openTranscript(transcript, page) {
    var id = picker.value
    var query = new URLSearchParams({ id: transcript, page: page, member: byId('txmember').value.trim() })
    api(txPath(id) + '?' + query)
      .then(function (data) {
        if (id !== picker.value || !data.enabled) return
        if (page === 0) txMessages.textContent = data.messages.length ? '' : 'no messages found.'
        else txMessages.textContent = ''
        data.messages.forEach(function (m) {
          var row = document.createElement('p')
          row.style.whiteSpace = 'pre-wrap'
          row.textContent = m.at + ' ' + m.author + ' (' + m.authorId + ')' + (m.tags ? ' [' + m.tags + ']' : '') + '\n' + m.lines.join('\n')
          txMessages.append(row)
        })
        txMore.hidden = page + 1 >= data.pages
        txMore.onclick = function () { openTranscript(transcript, page + 1) }
      })
      .catch(function (err) { txMessages.textContent = err.message })
  }

  function openEdits(page) {
    var id = picker.value
    var query = new URLSearchParams({ log: 1, page: page, member: byId('txmember').value.trim() })
    api(txPath(id) + '?' + query)
      .then(function (data) {
        if (id !== picker.value || !data.enabled) return
        txMessages.textContent = data.edits.length ? '' : 'nothing to show.'
        data.edits.forEach(function (e) {
          var row = document.createElement('p')
          row.style.whiteSpace = 'pre-wrap'
          var body = e.type === 'edit' ? 'before: ' + (e.before || '') + '\nafter: ' + (e.after || '') : e.before || '(no text)'
          row.textContent = new Date(e.at).toLocaleString() + ' ' + e.type + ' by ' + (e.author || 'unknown') + ' (' + (e.authorId || '?') + '), ' + chan(e.channelId) + '\n' + body
          txMessages.append(row)
        })
        txMore.hidden = !data.more
        txMore.onclick = function () { openEdits(page + 1) }
      })
      .catch(function (err) { txMessages.textContent = err.message })
  }

  byId('actsend').onclick = function () {
    var button = byId('actsend')
    button.disabled = true
    status.textContent = 'requesting...'
    api('/guilds/' + picker.value + '/actions', {
      action: byId('actkind').value,
      targetId: byId('acttarget').value.trim(),
      reason: byId('actreason').value,
      duration: byId('actduration').value.trim() || null,
    })
      .then(function () { status.textContent = 'requested. press confirm in the moderation log channel within 5 minutes.' })
      .catch(function (err) { if (!panel.hidden) status.textContent = 'not requested. ' + err.message })
      .then(function () { button.disabled = false })
  }

  byId('txedits').onclick = function () { openEdits(0) }
  txToggle.onclick = function () { loadTranscripts({ enabled: !txOn }) }

  function showTab() {
    var links = document.querySelectorAll('.tabs a')
    var name = location.hash.slice(1)
    var manager = manages()
    var target = document.querySelector('[data-tab="' + name.replace(/\W/g, '') + '"]')
    if (!target || (!manager && target.hasAttribute('data-manager'))) name = manager ? 'settings' : 'cases'
    document.querySelectorAll('[data-tab]').forEach(function (el) { el.classList.toggle('off', el.dataset.tab !== name) })
    links.forEach(function (a) { a.classList.toggle('on', a.hash === '#' + name) })
  }
  window.addEventListener('hashchange', showTab)
  showTab()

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
      data.guilds.forEach(function (g) {
        roles[g.id] = g.role
        picker.add(new Option(g.name, g.id))
      })
      if (data.guilds.length) return load()
      document.getElementById('wordbox').hidden = document.getElementById('casebox').hidden = true
      document.querySelector('.tabs').hidden = byId('actionbox').hidden = byId('accessbox').hidden = true
      document.getElementById('logbox').hidden = true
      picker.parentElement.hidden = settings.hidden = logs.hidden = logs.previousElementSibling.hidden = true
      status.textContent = 'no servers found where you have manage server or are on the access list, and basileus is added.'
    })
  }).catch(function () { status.textContent = 'could not reach the bot. try again in a minute.' })
})()
