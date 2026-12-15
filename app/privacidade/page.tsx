import type { Metadata } from "next"
import { LegalPage } from "@/components/legal-page"
import { PENDING, SITE } from "@/lib/site"

export const metadata: Metadata = { title: `Política de privacidade · ${SITE.name}` }

export default function PrivacyPage() {
  const company = SITE.companyName ?? PENDING
  const cnpj = SITE.companyDocument ?? PENDING
  const dpo = SITE.dpoEmail ?? PENDING

  return (
    <LegalPage title="Política de privacidade">
      <p>
        Esta política explica como o {SITE.name}, mantido por {company} (CNPJ {cnpj}), trata dados pessoais, conforme
        a Lei Geral de Proteção de Dados (Lei 13.709/2018, LGPD).
      </p>

      <h2>1. Quem decide sobre os dados</h2>
      <p>
        A empresa ou órgão que contrata o {SITE.name} (o cliente) decide quais dados das pessoas atendidas são
        registrados e para quê. Nesses dados, o cliente é o <strong>controlador</strong> e nós somos o{" "}
        <strong>operador</strong>: tratamos os dados só para prestar o serviço, conforme as instruções do cliente.
        Nos dados de cadastro de quem usa o sistema (gestores e atendentes) e de quem nos procura, somos o
        controlador.
      </p>

      <h2>2. Quais dados tratamos</h2>
      <ul>
        <li>Usuários do sistema: nome, e-mail, senha guardada de forma cifrada (hash), empresa e papel de acesso.</li>
        <li>
          Pessoas atendidas: nome, quando o cliente decide registrar, número da senha, serviço, horários de chegada,
          chamada e atendimento, local de atendimento e o motivo de prioridade escolhido na recepção.
        </li>
        <li>
          Clientes cadastrados pelo cliente, quando ele usa esse recurso: nome, e-mail, CPF ou CNPJ, telefones,
          endereço e observações.
        </li>
        <li>Registros técnicos: endereço IP, data e hora de acesso, para segurança e para corrigir falhas.</li>
      </ul>
      <p>
        O motivo de prioridade pode indicar uma condição de saúde (por exemplo, gestação ou deficiência), que a LGPD
        trata como dado sensível. O sistema guarda só a categoria da prioridade, nunca laudos ou documentos, e o
        painel da TV não mostra nomes.
      </p>

      <h2>3. Para que usamos</h2>
      <ul>
        <li>Organizar a fila, chamar as senhas na ordem legal e mostrar a chamada no painel.</li>
        <li>Gerar relatórios de atendimento para o cliente.</li>
        <li>Permitir o acesso dos usuários, enviar convites e e-mails de troca de senha.</li>
        <li>Manter o sistema seguro, investigar falhas e cumprir obrigações legais.</li>
      </ul>
      <p>
        As bases legais são a execução do contrato com o cliente, o cumprimento de obrigação legal (como o
        atendimento prioritário previsto em lei) e o legítimo interesse em manter o serviço seguro. Não vendemos dados
        pessoais e não os usamos para publicidade.
      </p>

      <h2>4. Com quem compartilhamos</h2>
      <p>Usamos fornecedores para operar o serviço, que só acessam os dados para essa finalidade:</p>
      <ul>
        <li>Vercel (hospedagem do site) e Neon (banco de dados), com servidores nos Estados Unidos.</li>
        <li>Resend (envio de e-mails de convite e de troca de senha).</li>
        <li>Google, apenas quando o usuário escolhe entrar com a conta Google.</li>
      </ul>
      <p>
        Como alguns servidores ficam fora do Brasil, há transferência internacional de dados, feita com fornecedores
        que adotam medidas de segurança e cláusulas contratuais de proteção de dados, conforme o art. 33 da LGPD.
      </p>

      <h2>5. Por quanto tempo guardamos</h2>
      <p>
        Os dados ficam guardados enquanto durar o contrato com o cliente. Ao fim do contrato, são excluídos ou
        devolvidos ao cliente, conforme combinado, exceto o que a lei exigir que seja mantido.
      </p>

      <h2>6. Segurança</h2>
      <p>
        O acesso é feito por conexão cifrada (HTTPS), as senhas são guardadas com hash, cada usuário só vê o que o seu
        papel permite e cada empresa só vê os próprios dados.
      </p>

      <h2>7. Cookies</h2>
      <p>
        Usamos apenas o cookie necessário para manter o usuário conectado. A medição de visitas do site é feita de
        forma agregada, sem cookies de publicidade.
      </p>

      <h2>8. Direitos dos titulares</h2>
      <p>
        Qualquer pessoa pode pedir confirmação, acesso, correção, anonimização, portabilidade ou exclusão dos seus
        dados, e informações sobre o compartilhamento (art. 18 da LGPD). Quem foi atendido por um cliente nosso deve
        fazer o pedido primeiro ao próprio cliente, que é o controlador; nós o ajudamos a responder.
      </p>

      <h2>9. Encarregado e contato</h2>
      <p>
        Pedidos e dúvidas sobre dados pessoais: {dpo}. Também é possível reclamar à Autoridade Nacional de Proteção de
        Dados (ANPD).
      </p>
    </LegalPage>
  )
}
