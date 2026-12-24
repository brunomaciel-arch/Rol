import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, ApiErro } from '../lib/api';
import { nomeArquivoDe, numeroDe, type Oficio } from '../lib/oficio';
import { PapelOficio } from '../components/PapelOficio';
import { Erro, Moldura } from './Imprimir';

export function ImprimirOficio() {
  const { id } = useParams();
  const [o, setO] = useState<Oficio | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    api.get<Oficio>(`/correspondencias/${id}`).then(setO).catch((e: ApiErro) => setErro(e.message));
  }, [id]);
  if (erro) return <Erro texto={erro} />;
  const marca = o?.status === 'rascunho' ? 'RASCUNHO' : o?.status === 'cancelado' ? 'CANCELADO' : undefined;
  return (
    <Moldura titulo={o ? `${numeroDe(o)} — ${o.assunto}` : 'Documento'} nomeArquivo={o ? nomeArquivoDe(o) : 'Documento'} pronto={!!o} aviso={o?.status === 'rascunho' ? 'Este documento ainda é um rascunho. Expeça-o para receber o número e sair sem a marca d’água.' : null}>
      {o && <PapelOficio o={o} igreja={o.igreja} timbre={o.timbre} marca={marca} />}
    </Moldura>
  );
}
