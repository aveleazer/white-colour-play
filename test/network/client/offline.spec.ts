/**
 * @jest-environment-options {"url": "https://play.example.org/"}
 */
// White Colour fork: with the network switched off nothing leaves the page.
import { network } from "../../../src/network/client/constants"
import { logusage } from "../../../src/utils/usage"
import { shorten } from "../../../src/utils/shorten"
import { ScoreReporter } from "../../../src/network/client/scorereporter"
import { LobbyIndicator } from "../../../src/view/lobbyindicator"
import { Session } from "../../../src/network/client/session"
import { initDom } from "../../view/dom"

describe("network switched off", () => {
  const originalFetch = globalThis.fetch
  let fetchMock: jest.Mock

  beforeEach(() => {
    initDom()
    fetchMock = jest.fn(() => Promise.resolve({ ok: true, json: () => ({}) }))
    globalThis.fetch = fetchMock as any
    network.enabled = false
  })

  afterEach(() => {
    network.enabled = true
    globalThis.fetch = originalFetch
    Session.reset()
  })

  it("usage stats are not sent", () => {
    expect(globalThis.location.hostname).toBe("play.example.org")
    logusage()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("link shortener hands back the long link", () => {
    const processRef = globalThis.process
    // shorten() bypasses the network under node; pretend to be a browser.
    ;(globalThis as any).process = undefined
    const action = jest.fn()
    try {
      shorten("https://play.example.org/?state=x", action)
    } finally {
      ;(globalThis as any).process = processRef
    }
    expect(fetchMock).not.toHaveBeenCalled()
    expect(action).toHaveBeenCalledWith("https://play.example.org/?state=x")
  })

  it("scores and arena results are not uploaded", async () => {
    const reporter = new ScoreReporter()
    await reporter.submitMatchResult({
      winner: "Someone",
      winnerScore: 1,
      ruleType: "whitecolour",
    } as any)
    await reporter.submitTournamentResult("t", "table", "w")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("lobby presence does not connect", async () => {
    const indicator = new LobbyIndicator(false, false, {
      rulename: "whitecolour",
    } as any)
    await indicator.init()
    expect(indicator.getMessagingClient()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
