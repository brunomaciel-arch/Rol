import { type ReactNode } from 'react';
import { Botao, Dialogo } from './ui';

/** Pergunta antes de excluir um registro. */
export function Confirmar({ aberto, titulo, children, acao = 'Excluir', aoFechar, aoConfirmar }: { aberto: boolean; titulo: string; children: ReactNode; acao?: string; aoFechar: () => void; aoConfirmar: () => void }) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo={titulo} largura="max-w-md" rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="perigo" onClick={aoConfirmar}>{acao}</Botao></>}>
      <div className="text-sm text-chumbo-300">{children}</div>
    </Dialogo>
  );
}
