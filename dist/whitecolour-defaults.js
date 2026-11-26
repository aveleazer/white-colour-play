// White Colour fork: whitecolour.html always runs The White Colour mode.
// Fills in the full-table defaults and drops parameters that would switch the
// page into networked, bot or replay modes. Runs before the game bundle,
// rewriting the address without a reload.
;(function () {
  var params = new URLSearchParams(location.search)
  var dropped = ["websocketserver", "lobbyUrl", "bot", "spectator", "state"]
  for (var i = 0; i < dropped.length; i++) {
    params.delete(dropped[i])
  }
  params.set("ruletype", "whitecolour")
  if (!params.has("tableSize")) params.set("tableSize", "12")
  if (!params.has("reds")) params.set("reds", "15")
  var query = "?" + params.toString()
  if (query !== location.search) {
    history.replaceState(null, "", location.pathname + query + location.hash)
  }
})()
