"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Maximize, Volume2, VolumeX } from "lucide-react"

interface CalledTicket {
  id: string
  ticketCode: string | null
  counter: string | null
  calledAt: string | null
}

interface WaitingTicket {
  id: string
  ticketCode: string | null
}

interface PanelData {
  current: CalledTicket | null
  recent: CalledTicket[]
  next: WaitingTicket[]
  waiting: number
}

// "A012" falado como "A, zero, um, dois" soa estranho; "A 12" fica natural.
// Siglas de serviço são soletradas: "TR107" vira "T R 107".
function spokenTicket(code: string) {
  const prefix = code.replace(/\d+$/, "")
  const number = Number(code.slice(prefix.length))
  return `${prefix.split("").join(" ")} ${number}`
}

function beep(ctx: AudioContext) {
  const now = ctx.currentTime
  ;[0, 0.35].forEach((offset, i) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = i === 0 ? 880 : 660
    gain.gain.setValueAtTime(0.0001, now + offset)
    gain.gain.exponentialRampToValueAtTime(0.4, now + offset + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.3)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now + offset)
    osc.stop(now + offset + 0.32)
  })
}

export default function PainelPage() {
  const [data, setData] = useState<PanelData | null>(null)
  const [error, setError] = useState("")
  const [soundOn, setSoundOn] = useState(false)
  const [flash, setFlash] = useState(false)
  const [clock, setClock] = useState("")
  const audioRef = useRef<AudioContext | null>(null)
  const lastCallRef = useRef<string | null>(null)

  const announce = useCallback((ticket: CalledTicket) => {
    setFlash(true)
    setTimeout(() => setFlash(false), 4000)
    const ctx = audioRef.current
    if (!ctx || !ticket.ticketCode) return
    beep(ctx)
    if ("speechSynthesis" in window) {
      const text = `Senha ${spokenTicket(ticket.ticketCode)}${ticket.counter ? `, ${ticket.counter}` : ""}`
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = "pt-BR"
      setTimeout(() => window.speechSynthesis.speak(utterance), 800)
    }
  }, [])

  const load = useCallback(async () => {
    try {
      // /painel?servicos=TR,PS mostra só as senhas desses serviços (um painel por sala ou andar).
      const servicos = new URLSearchParams(window.location.search).get("servicos")
      const url = servicos ? `/api/queues/panel?servicos=${encodeURIComponent(servicos)}` : "/api/queues/panel"
      const res = await fetch(url, { cache: "no-store" })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(body.error || "Não foi possível carregar o painel")
        return
      }
      setError("")
      setData(body)
      const current: CalledTicket | null = body.current
      const key = current ? `${current.id}:${current.calledAt}` : null
      // Na primeira carga só guarda a chamada atual; anuncia apenas as novas.
      if (lastCallRef.current !== null && key && key !== lastCallRef.current) announce(current!)
      lastCallRef.current = key ?? ""
    } catch {
      setError("Sem conexão. Tentando de novo...")
    }
  }, [announce])

  useEffect(() => {
    load()
    const timer = setInterval(load, 2000)
    return () => clearInterval(timer)
  }, [load])

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }))
    tick()
    const timer = setInterval(tick, 10000)
    return () => clearInterval(timer)
  }, [])

  function toggleSound() {
    if (soundOn) {
      setSoundOn(false)
      audioRef.current?.close()
      audioRef.current = null
      return
    }
    // O navegador só libera som depois de um clique na página.
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    audioRef.current = new Ctx()
    beep(audioRef.current)
    setSoundOn(true)
  }

  function fullscreen() {
    document.documentElement.requestFullscreen?.().catch(() => {})
  }

  const current = data?.current
  const next = data?.next ?? []

  // Tela clara nas cores do sistema e sem nome de ninguém: no meio a senha chamada agora,
  // de um lado as últimas chamadas e do outro as 3 que esperam há mais tempo.
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-4 bg-primary px-6 py-4 text-primary-foreground lg:px-10">
        <div className="min-w-0">
          <p className="text-2xl font-bold">Painel de senhas</p>
          <p className="text-sm opacity-90">
            {data ? `${data.waiting} ${data.waiting === 1 ? "pessoa aguardando" : "pessoas aguardando"}` : "Carregando..."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-4xl font-bold tabular-nums">{clock}</span>
          <button
            type="button"
            onClick={toggleSound}
            className="inline-flex items-center gap-2 rounded-md border border-white/60 px-3 py-2 text-sm hover:bg-white/15"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {soundOn ? "Som ligado" : "Ativar som"}
          </button>
          <button
            type="button"
            onClick={fullscreen}
            aria-label="Tela cheia"
            className="rounded-md border border-white/60 p-2 hover:bg-white/15"
          >
            <Maximize className="h-4 w-4" />
          </button>
        </div>
      </header>

      {error && <p className="mx-6 mt-4 rounded-md bg-red-100 px-4 py-2 text-sm text-red-800 lg:mx-10">{error}</p>}

      <main className="grid flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-4 lg:p-10">
        <section className="order-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:order-1">
          <p className="mb-4 text-xl font-semibold uppercase tracking-wide text-slate-500">Últimas chamadas</p>
          {data && data.recent.length === 0 ? (
            <p className="text-slate-400">Nenhuma ainda hoje.</p>
          ) : (
            <ul className="space-y-3">
              {data?.recent.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-4 rounded-lg bg-slate-100 px-4 py-3">
                  <span className="text-4xl font-bold tabular-nums text-slate-800">{t.ticketCode}</span>
                  <span className="truncate text-lg text-slate-500">{t.counter || ""}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className={`order-1 flex flex-col items-center justify-center rounded-2xl p-8 text-center shadow-lg transition-colors lg:order-2 lg:col-span-2 ${
            flash ? "bg-secondary text-secondary-foreground" : current ? "bg-primary text-primary-foreground" : "bg-white text-slate-400 border border-slate-200"
          }`}
        >
          <p className="text-2xl font-semibold uppercase tracking-widest opacity-90 lg:text-3xl">{current ? "Senha chamada" : "Aguarde"}</p>
          <p className="my-4 text-[22vw] font-black leading-none tabular-nums lg:text-[11vw]">{current?.ticketCode ?? "---"}</p>
          <p className="text-3xl font-semibold lg:text-5xl">
            {current ? current.counter || "Dirija-se ao atendimento" : "Você será chamado por aqui"}
          </p>
        </section>

        <section className="order-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xl font-semibold uppercase tracking-wide text-slate-500">Próximas</p>
          <p className="mb-4 text-sm text-slate-400">Esperando há mais tempo</p>
          {next.length === 0 ? (
            <p className="text-slate-400">Ninguém aguardando.</p>
          ) : (
            <ul className="space-y-3">
              {next.map((t) => (
                <li key={t.id} className="rounded-lg border-2 border-cyan-200 bg-cyan-50 px-4 py-3 text-center">
                  <span className="text-4xl font-bold tabular-nums text-primary">{t.ticketCode}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-slate-400">Pessoas com prioridade pela lei podem ser chamadas antes.</p>
        </section>
      </main>
    </div>
  )
}
