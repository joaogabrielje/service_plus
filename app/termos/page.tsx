import type { Metadata } from "next"
import Link from "next/link"
import { LegalPage } from "@/components/legal-page"
import { PENDING, SITE } from "@/lib/site"

export const metadata: Metadata = { title: `Termos de uso · ${SITE.name}` }

export default function TermsPage() {
  const company = SITE.companyName ?? PENDING
  const cnpj = SITE.companyDocument ?? PENDING
  const contact = SITE.contactEmail ?? PENDING

  return (
    <LegalPage title="Termos de uso">
      <p>
        Estes termos valem para o uso do {SITE.name}, sistema de gestão de filas e senhas mantido por {company} (CNPJ{" "}
        {cnpj}). Ao criar uma conta ou usar o sistema, você concorda com eles.
      </p>

      <h2>1. O serviço</h2>
      <p>
        O {SITE.name} permite emitir senhas por serviço, ordenar a fila pela prioridade prevista em lei, encaminhar
        senhas entre setores, chamar pelo painel e consultar relatórios. Novos recursos podem ser incluídos e recursos
        podem mudar, sem tirar do cliente o que já foi contratado.
      </p>

      <h2>2. Contas e acesso</h2>
      <ul>
        <li>O cliente (empresa ou órgão) é responsável por quem ele convida e pelo papel de cada usuário.</li>
        <li>Cada usuário deve manter a própria senha em sigilo e avisar se suspeitar de uso indevido.</li>
        <li>Não é permitido tentar acessar dados de outra empresa nem atrapalhar o funcionamento do sistema.</li>
      </ul>

      <h2>3. Responsabilidades do cliente</h2>
      <ul>
        <li>
          Registrar dados das pessoas atendidas só quando houver base legal e informar essas pessoas, como controlador
          dos dados (veja a <Link href="/privacidade" className="text-primary underline">política de privacidade</Link>).
        </li>
        <li>
          Conferir o direito à prioridade na recepção. O sistema ordena a fila conforme o motivo escolhido, mas a
          verificação de documentos e a decisão no atendimento são do cliente.
        </li>
        <li>Manter os equipamentos, a internet e a TV do painel em funcionamento no local de atendimento.</li>
      </ul>

      <h2>4. Planos e pagamento</h2>
      <p>
        O preço, o período de teste e os limites de cada plano são os da proposta ou da página de contratação aceita
        pelo cliente. A falta de pagamento pode levar à suspensão do acesso, com aviso prévio.
      </p>

      <h2>5. Disponibilidade</h2>
      <p>
        Trabalhamos para manter o sistema no ar e corrigir falhas rapidamente, mas podem ocorrer paradas para
        manutenção ou por falhas de fornecedores. Níveis de disponibilidade garantidos, quando houver, constam do
        contrato do plano.
      </p>

      <h2>6. Dados e privacidade</h2>
      <p>
        Os dados registrados pelo cliente pertencem ao cliente. Tratamos esses dados conforme a política de
        privacidade e a LGPD. Ao fim do contrato, o cliente pode pedir a exportação dos seus dados.
      </p>

      <h2>7. Limitação de responsabilidade</h2>
      <p>
        Não respondemos por decisões de atendimento tomadas pelo cliente nem por danos causados por uso em desacordo
        com estes termos. Nossa responsabilidade, quando existir, fica limitada ao valor pago pelo cliente nos 12 meses
        anteriores ao fato, exceto quando a lei não permitir essa limitação.
      </p>

      <h2>8. Cancelamento</h2>
      <p>
        O cliente pode cancelar a qualquer momento, conforme as condições do plano. Podemos encerrar contas que violem
        estes termos.
      </p>

      <h2>9. Alterações e contato</h2>
      <p>
        Avisaremos os clientes sobre mudanças relevantes nestes termos. Dúvidas: {contact}. Estes termos seguem a lei
        brasileira.
      </p>
    </LegalPage>
  )
}
