"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Maximize, Volume2, VolumeX } from "lucide-react"

interface CalledTicket {
  id: string
  ticketCode: string | null
  counter: string | null
  calledAt: string | null
}

interface PanelData {
  organization: string | null
  current: CalledTicket | null
  recent: CalledTicket[]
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
    const timer = setInterval(load, 3000)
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

  return (
    <div className="flex min-h-screen flex-col p-6 lg:p-10">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold text-slate-300">{data?.organization || "Painel de senhas"}</p>
          <p className="text-sm text-slate-400">
            {data ? `${data.waiting} ${data.waiting === 1 ? "pessoa aguardando" : "pessoas aguardando"}` : "Carregando..."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-3xl font-bold tabular-nums">{clock}</span>
          <button
            type="button"
            onClick={toggleSound}
            className="inline-flex items-center gap-2 rounded-md border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {soundOn ? "Som ligado" : "Ativar som"}
          </button>
          <button
            type="button"
            onClick={fullscreen}
            aria-label="Tela cheia"
            className="rounded-md border border-slate-600 p-2 hover:bg-slate-800"
          >
            <Maximize className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && <p className="mt-4 rounded-md bg-red-900/60 px-4 py-2 text-sm">{error}</p>}

      <div className="mt-6 grid flex-1 grid-cols-1 gap-6 lg:grid-cols-3">
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border-4 p-8 text-center transition-colors lg:col-span-2 ${
            flash ? "border-amber-400 bg-amber-500/20" : "border-slate-700 bg-slate-900"
          }`}
        >
          <p className="text-2xl uppercase tracking-widest text-slate-300 lg:text-3xl">Senha</p>
          <p className="my-4 text-[22vw] font-black leading-none tabular-nums lg:text-[14vw]">
            {current?.ticketCode ?? "---"}
          </p>
          <p className="text-3xl font-semibold text-slate-200 lg:text-5xl">{current?.counter || (current ? "Dirija-se ao atendimento" : "Aguarde ser chamado")}</p>
        </div>

        <div className="rounded-2xl border border-slate-700 bg-slate-900 p-6">
          <p className="mb-4 text-xl font-semibold text-slate-300">Últimas chamadas</p>
          {data && data.recent.length === 0 ? (
            <p className="text-slate-400">Nenhuma ainda hoje.</p>
          ) : (
            <ul className="space-y-3">
              {data?.recent.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-4 rounded-lg bg-slate-800 px-4 py-3">
                  <span className="text-4xl font-bold tabular-nums">{t.ticketCode}</span>
                  <span className="truncate text-lg text-slate-300">{t.counter || ""}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
