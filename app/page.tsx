import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Accessibility,
  ArrowRight,
  ArrowRightLeft,
  BarChart3,
  Check,
  DoorOpen,
  Monitor,
  Ticket,
  UserCog,
} from "lucide-react"
import Link from "next/link"
import { PLANS, formatPlanPrice } from "@/lib/plans"
import { SITE } from "@/lib/site"
import { SiteFooter } from "@/components/site-footer"

const FEATURES = [
  {
    icon: Ticket,
    title: "Senhas por serviço",
    text: "Cada setor tem sua sigla e sua numeração do dia, como TR001 na triagem e PS002 na psicologia.",
  },
  {
    icon: Accessibility,
    title: "Prioridade legal",
    text: "Segue a Lei 10.048 e o Estatuto da Pessoa Idosa: 80 anos ou mais primeiro, depois os demais prioritários e, por último, doadores de sangue.",
  },
  {
    icon: ArrowRightLeft,
    title: "Encaminhamento",
    text: "A recepção ou o atendente encaminha a senha para outro setor ou direto para um profissional, sem perder o histórico.",
  },
  {
    icon: Monitor,
    title: "Painel de TV com voz",
    text: "Mostra a senha chamada e o local em destaque, as últimas chamadas e as próximas, com aviso sonoro. Não mostra nomes.",
  },
  {
    icon: DoorOpen,
    title: "Guichês, salas e consultórios",
    text: "O gestor cadastra os locais. Cada atendente abre o seu, e o sistema não deixa duas pessoas no mesmo local.",
  },
  {
    icon: UserCog,
    title: "Uma tela para cada papel",
    text: "Recepção emite senhas, atendente chama e atende, gestor acompanha todas as filas e libera locais.",
  },
  {
    icon: BarChart3,
    title: "Relatório da fila",
    text: "Tempo médio de espera e de atendimento, desistências e horários de maior movimento por serviço.",
  },
]

const STEPS = [
  { title: "Cadastre os serviços e locais", text: "Defina os setores, as siglas das senhas e os guichês ou salas." },
  { title: "Emita as senhas na recepção", text: "Escolha o serviço e o motivo de prioridade, se houver." },
  { title: "Chame pelo painel", text: "O atendente chama a próxima e a TV mostra a senha e o local." },
]

export default function LandingPage() {
  const contactHref = SITE.contactEmail ? `mailto:${SITE.contactEmail}` : "/auth/criar-empresa"

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center space-x-2">
            <Ticket className="h-8 w-8 text-primary" />
            <span className="text-xl font-bold text-foreground">{SITE.name}</span>
          </Link>
          <nav className="hidden items-center space-x-6 md:flex">
            <Link href="#recursos" className="text-muted-foreground transition-colors hover:text-foreground">
              Recursos
            </Link>
            <Link href="#como-funciona" className="text-muted-foreground transition-colors hover:text-foreground">
              Como funciona
            </Link>
            <Link href="#planos" className="text-muted-foreground transition-colors hover:text-foreground">
              Planos
            </Link>
            <Link href="#contato" className="text-muted-foreground transition-colors hover:text-foreground">
              Contato
            </Link>
          </nav>
          <div className="flex items-center space-x-3">
            <Link href="/auth/login">
              <Button variant="outline">Entrar</Button>
            </Link>
            <Link href="/auth/criar-empresa" className="hidden sm:block">
              <Button>Testar grátis</Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="px-4 py-20">
        <div className="container mx-auto text-center">
          <h1 className="mb-6 text-balance text-4xl font-bold md:text-6xl">
            Filas organizadas, <span className="text-primary">atendimento sem confusão</span>
          </h1>
          <p className="mx-auto mb-8 max-w-2xl text-balance text-xl text-muted-foreground">
            Senhas por serviço, prioridade legal, encaminhamento entre setores e painel de TV para clínicas, órgãos
            públicos e qualquer lugar que atende por ordem de chegada.
          </p>
          <div className="flex flex-col justify-center gap-4 sm:flex-row">
            <Link href="/auth/criar-empresa">
              <Button size="lg" className="px-8 text-lg">
                Testar grátis
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
            <Link href="#como-funciona">
              <Button size="lg" variant="outline" className="bg-transparent px-8 text-lg">
                Ver como funciona
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section id="recursos" className="bg-muted/50 px-4 py-20">
        <div className="container mx-auto">
          <div className="mb-16 text-center">
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">O que o sistema faz</h2>
            <p className="mx-auto max-w-2xl text-xl text-muted-foreground">
              Do momento em que a pessoa chega até o fim do atendimento.
            </p>
          </div>
          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <Card key={title} className="border-border transition-shadow hover:shadow-lg">
                <CardHeader>
                  <Icon className="mb-4 h-12 w-12 text-primary" />
                  <CardTitle>{title}</CardTitle>
                  <CardDescription>{text}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section id="como-funciona" className="px-4 py-20">
        <div className="container mx-auto">
          <h2 className="mb-12 text-center text-3xl font-bold md:text-4xl">Como funciona</h2>
          <div className="grid gap-8 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <div key={step.title} className="text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
                  {i + 1}
                </div>
                <h3 className="mb-2 text-lg font-semibold">{step.title}</h3>
                <p className="text-muted-foreground">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="planos" className="bg-muted/50 px-4 py-20">
        <div className="container mx-auto">
          <div className="mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">Planos</h2>
            <p className="text-xl text-muted-foreground">Fale com a gente para montar o plano da sua operação.</p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {PLANS.map((plan) => (
              <Card key={plan.id} className={plan.highlight ? "border-2 border-primary" : "border-border"}>
                <CardHeader>
                  <CardTitle>{plan.name}</CardTitle>
                  <CardDescription>{plan.description}</CardDescription>
                  <p className="pt-2 text-2xl font-bold">{formatPlanPrice(plan)}</p>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm">
                    {plan.features.map((f) => (
                      <li key={f} className="flex gap-2">
                        <Check className="h-4 w-4 shrink-0 text-primary" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section id="contato" className="bg-primary px-4 py-20 text-primary-foreground">
        <div className="container mx-auto text-center">
          <h2 className="mb-4 text-3xl font-bold md:text-4xl">Quer organizar a fila da sua unidade?</h2>
          <p className="mx-auto mb-8 max-w-2xl text-xl opacity-90">
            Conte como é o seu atendimento e a gente ajuda a configurar os serviços, os locais e o painel.
          </p>
          <Link href={contactHref}>
            <Button size="lg" variant="secondary" className="px-8 text-lg">
              {SITE.contactEmail ? "Falar com a gente" : "Testar grátis"}
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
