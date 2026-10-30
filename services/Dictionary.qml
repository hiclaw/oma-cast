import QtQuick
import Quickshell.Io
import "../core/Dictionary.js" as Dictionary

// Offline English–Chinese lookup for the root search (core/Dictionary.js).
// One read-only sqlite3 process per debounced word; the database is built by
// `omacast dict install`, so no query leaves the machine.
Item {
  id: service

  property string dbPath: ""
  property bool enabled: true
  property int revision: 0
  property var entry: null
  property string currentQuery: ""
  property var cached: ({})
  property var pending: null
  property var inflight: null

  readonly property int cacheLimit: 64

  signal message(string level, string text)

  function entryFor(query) {
    var word = Dictionary.normalize(query)
    if (!word) return null
    var key = word.toLowerCase()
    return Object.prototype.hasOwnProperty.call(cached, key) ? cached[key] : null
  }

  function setQuery(query, atRoot, filter) {
    if (!atRoot || filter !== "all" || !Dictionary.looksLikeWord(query)) {
      pending = null
      timer.stop()
      currentQuery = ""
      if (service.entry !== null) {
        service.entry = null
        service.revision++
      }
      return
    }
    var word = Dictionary.normalize(query)
    service.currentQuery = word
    var key = word.toLowerCase()
    if (Object.prototype.hasOwnProperty.call(cached, key)) {
      var hit = cached[key]
      if (service.entry !== hit) {
        service.entry = hit
        service.revision++
      }
      return
    }
    pending = { word: word }
    timer.restart()
  }

  function run() {
    if (!pending) return
    if (!service.enabled || !service.dbPath) return
    // One process at a time keeps an old reply from landing on a new word.
    if (lookup.running) { timer.restart(); return }
    var request = service.pending
    service.pending = null
    service.inflight = request
    lookup.sql = Dictionary.lookupSql(request.word)
    lookup.stdinEnabled = true
    lookup.command = ["sqlite3", "-readonly", "-batch", "-json", service.dbPath]
    lookup.running = true
    timeout.restart()
  }

  function remember(word, row) {
    var key = word.toLowerCase()
    service.cached[key] = row
    var keys = Object.keys(service.cached)
    while (keys.length > service.cacheLimit) {
      delete service.cached[keys.shift()]
    }
  }

  function finish(text) {
    timeout.stop()
    var request = service.inflight
    service.inflight = null
    if (!request) return
    var row = Dictionary.parse(text)
    service.remember(request.word, row)
    if (request.word.toLowerCase() !== service.currentQuery.toLowerCase()) return
    service.entry = row
    service.revision++
  }

  function fail(message) {
    if (!service.enabled) return
    timer.stop()
    timeout.stop()
    service.pending = null
    service.inflight = null
    if (lookup.running) lookup.running = false
    service.enabled = false
    service.message("warning", message)
  }

  Timer {
    id: timer
    interval: 110
    onTriggered: service.run()
  }

  Timer {
    id: timeout
    interval: 1200
    onTriggered: service.fail("Dictionary lookup timed out; check the database with omacast dict status")
  }

  Process {
    id: lookup
    property string sql: ""
    command: []
    stdinEnabled: true
    onStarted: {
      write(lookup.sql)
      lookup.sql = ""
      lookup.stdinEnabled = false
    }
    stdout: StdioCollector {
      onStreamFinished: service.finish(text)
    }
    onExited: function(exitCode, exitStatus) {
      if (exitCode === 0 && exitStatus === 0) return
      service.fail("Dictionary database is missing or unreadable; run omacast dict install")
    }
  }
}
