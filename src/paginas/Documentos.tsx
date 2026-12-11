// Cartas, certidões e declarações emitidas, com numeração anual, e os modelos de texto.

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FilePlus2, FileText, Printer, Ban } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { dataBR } from '../lib/formato';
import type { DocumentoResumo } from '../lib/tiposDocs';
import { EmitirDocumento } from '../components/EmitirDocumento';
import { EditorModelos } from '../components/EditorModelos';
import { Abas, Botao, Cabecalho, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, Selecao, Selo, Vazio } from '../components/ui';

export function Documentos() {
  const [aba, setAba] = useState<'emitidos' | 'modelos'>('emitidos');
  const [emitir, setEmitir] = useState(false);
  return (
    <>
      <Cabecalho
        sobretitulo="Secretaria"
        titulo="Cartas e certidões"
        subtitulo="Carta de transferência, certidões de batismo e de profissão de fé, declaração de membro e carta de recomendação — numeradas por ano."
        acoes={<Botao variante="primario" onClick={() => setEmitir(true)}><FilePlus2 className="size-4" /> Emitir documento</Botao>}
      />
      <Abas abas={[{ id: 'emitidos', rotulo: 'Emitidos' }, { id: 'modelos', rotulo: 'Modelos de texto' }]} ativa={aba} aoMudar={setAba} />
      <div className="mt-6">{aba === 'emitidos' ? <Emitidos aoEmitir={() => setEmitir(true)} /> : <EditorModelos categoria="documento" />}</div>
      <EmitirDocumento aberto={emitir} aoFechar={() => setEmitir(false)} />
    </>
  );
}

function Emitidos({ aoEmitir }: { aoEmitir: () => void }) {
  const toast = useToast();
  const nav = useNavigate();
  const [ano, setAno] = useState(String(new Date().getFullYear()));
  const [tipo, setTipo] = useState('');
  const [cancelar, setCancelar] = useState<DocumentoResumo | null>(null);
  const [motivo, setMotivo] = useState('');
  const { dados, erro, carregando, recarregar } = useDados<DocumentoResumo[]>(`/documentos?${new URLSearchParams({ ...(ano ? { ano } : {}), ...(tipo ? { tipo } : {}) })}`, [ano, tipo]);
  if (erro) return <FalhaCarga erro={erro} />;
  const confirmarCancelamento = async () => {
    try {
      await api.post(`/documentos/${cancelar!.id}/cancelar`, { motivo });
      toast('ok', 'Documento cancelado. O número continua reservado.');
      setCancelar(null);
      setMotivo('');
      recarregar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const anos = Array.from({ length: 8 }, (_, i) => String(new Date().getFullYear() - i));
  return (
    <Cartao
      titulo="Documentos emitidos"
      acao={
        <div className="flex gap-2">
          <Selecao className="w-52" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos os tipos</option>
            <option value="carta_transferencia">Cartas de transferência</option>
            <option value="certidao_batismo">Certidões de batismo</option>
            <option value="certidao_profissao">Certidões de profissão de fé</option>
            <option value="declaracao_membro">Declarações de membro</option>
            <option value="carta_recomendacao">Cartas de recomendação</option>
          </Selecao>
          <Selecao className="w-28" value={ano} onChange={(e) => setAno(e.target.value)}>
            <option value="">Todos</option>
            {anos.map((a) => <option key={a}>{a}</option>)}
          </Selecao>
        </div>
      }
    >
      {carregando && !dados ? (
        <Carregando />
      ) : !dados?.length ? (
        <Vazio icone={<FileText className="size-8" />} titulo="Nenhum documento" texto="Emita cartas e certidões por aqui ou pela ficha do membro." acao={<Botao onClick={aoEmitir}>Emitir documento</Botao>} />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
              <th className="py-2 pr-3 font-medium">Número</th>
              <th className="py-2 pr-3 font-medium">Documento</th>
              <th className="py-2 pr-3 font-medium">Pessoa</th>
              <th className="py-2 pr-3 font-medium">Emissão</th>
              <th className="py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {dados.map((d) => (
              <tr key={d.id} className="border-b border-carvao-700/50">
                <td className="py-2 pr-3 font-mono text-xs text-chumbo-300">{d.sigla} {String(d.numero).padStart(3, '0')}/{d.ano}</td>
                <td className="py-2 pr-3">
                  {d.rotulo}
                  {d.destino && <span className="block text-[11px] text-chumbo-500">→ {d.destino}</span>}
                </td>
                <td className="py-2 pr-3"><Link to={`/membros/${d.pessoa_id}`} className="hover:text-ouro-300">{d.pessoa_nome}</Link></td>
                <td className="py-2 pr-3 text-xs text-chumbo-400">{dataBR(d.emitido_em)}</td>
                <td className="py-2 text-right whitespace-nowrap">
                  {d.cancelado_em ? <Selo tom="perigo">cancelado</Selo> : null}
                  <Botao tamanho="sm" variante="fantasma" onClick={() => nav(`/imprimir/documento/${d.id}`)}><Printer className="size-3.5" /> Abrir</Botao>
                  {!d.cancelado_em && <Botao tamanho="sm" variante="fantasma" onClick={() => setCancelar(d)} aria-label="Cancelar documento"><Ban className="size-3.5" /></Botao>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialogo
        aberto={!!cancelar}
        aoFechar={() => setCancelar(null)}
        titulo="Cancelar documento"
        subtitulo={cancelar ? `${cancelar.sigla} ${String(cancelar.numero).padStart(3, '0')}/${cancelar.ano} — ${cancelar.pessoa_nome}` : ''}
        rodape={<><Botao variante="fantasma" onClick={() => setCancelar(null)}>Voltar</Botao><Botao variante="perigo" disabled={motivo.trim().length < 5} onClick={confirmarCancelamento}>Cancelar documento</Botao></>}
      >
        <p className="mb-4 text-sm text-chumbo-300">O documento continua no histórico, marcado como cancelado, e o número não é reutilizado. Se ele registrou uma carta expedida, retifique a movimentação na ficha da pessoa.</p>
        <Campo rotulo="Motivo"><Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: emitido com dado errado; substituído pelo nº …" /></Campo>
      </Dialogo>
    </Cartao>
  );
}
