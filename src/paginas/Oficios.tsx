// Ofícios e documentos: expedidos pelo Conselho ou pelo pastor, recebidos e papel timbrado.

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FilePlus2, Inbox, Mail, Paperclip, Printer, Upload, Trash2, FilePen, Search } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useDados, useToast } from '../lib/contexto';
import { dataBR, hoje } from '../lib/formato';
import { numeroDe, type DocResumo, type IgrejaTimbre, type Oficio, type Timbre } from '../lib/oficio';
import { DocumentoRecebido } from '../components/DocumentoRecebido';
import { PapelOficio } from '../components/PapelOficio';
import { Abas, Botao, Cabecalho, Caixa, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, Selecao, Selo, Vazio, cx } from '../components/ui';

type Aba = 'expedido' | 'recebido' | 'timbre';
interface Lista {
  itens: DocResumo[];
  pendentes: number;
  rascunhos: number;
}
const TOM: Record<string, string> = { rascunho: 'alerta', expedido: 'ok', cancelado: 'perigo', pendente: 'alerta', resolvido: 'ok' };

export function Oficios() {
  const [params, setParams] = useSearchParams();
  const aba = (['expedido', 'recebido', 'timbre'].includes(params.get('aba') ?? '') ? params.get('aba') : 'expedido') as Aba;
  const [novo, setNovo] = useState(false);
  const [recebido, setRecebido] = useState<number | 'novo' | null>(null);
  const { dados: n } = useDados<Lista>('/correspondencias?status=rascunho');
  return (
    <>
      <Cabecalho
        sobretitulo="Conselho e secretaria"
        titulo="Ofícios e documentos"
        subtitulo="Ofícios, requerimentos e comunicados do Conselho e do pastor, prontos em PDF, e os documentos recebidos."
        acoes={
          <>
            <Botao onClick={() => setRecebido('novo')}><Inbox className="size-4" /> Registrar recebido</Botao>
            <Botao variante="primario" onClick={() => setNovo(true)}><FilePlus2 className="size-4" /> Novo documento</Botao>
          </>
        }
      />
      <Abas
        abas={[
          { id: 'expedido', rotulo: 'Criados' },
          { id: 'recebido', rotulo: 'Recebidos', n: n?.pendentes || undefined },
          { id: 'timbre', rotulo: 'Papel timbrado' },
        ]}
        ativa={aba}
        aoMudar={(a) => setParams({ aba: a }, { replace: true })}
      />
      <div className="mt-6">{aba === 'timbre' ? <PapelTimbrado /> : <ListaDocumentos key={aba} sentido={aba} aoNovo={() => (aba === 'recebido' ? setRecebido('novo') : setNovo(true))} aoAbrir={setRecebido} />}</div>
      {novo && <NovoDocumento aoFechar={() => setNovo(false)} />}
      {recebido && <DocumentoRecebido id={recebido === 'novo' ? null : recebido} aoFechar={() => setRecebido(null)} />}
    </>
  );
}

function ListaDocumentos({ sentido, aoNovo, aoAbrir }: { sentido: 'expedido' | 'recebido'; aoNovo: () => void; aoAbrir: (id: number) => void }) {
  const [ano, setAno] = useState('');
  const [status, setStatus] = useState('');
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTermo(busca), 200);
    return () => clearTimeout(t);
  }, [busca]);
  const { dados, erro, carregando } = useDados<Lista>(`/correspondencias?${new URLSearchParams({ sentido, ...(ano ? { ano } : {}), ...(status ? { status } : {}), ...(termo ? { busca: termo } : {}) })}`, [sentido, ano, status, termo]);
  if (erro) return <FalhaCarga erro={erro} />;
  const anos = Array.from({ length: 8 }, (_, i) => String(new Date().getFullYear() - i));
  const rec = sentido === 'recebido';
  return (
    <Cartao
      titulo={rec ? 'Documentos recebidos' : 'Documentos criados'}
      acao={
        <div className="flex flex-wrap justify-end gap-2">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-2.5 left-3 size-4 text-chumbo-500" />
            <Entrada className="w-56 pl-9" aria-label="Buscar documento" placeholder={rec ? 'Assunto ou remetente' : 'Assunto, destinatário ou nº'} value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <Selecao className="w-36" aria-label="Situação" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todas</option>
            {(rec ? [['pendente', 'Pendentes'], ['resolvido', 'Resolvidos']] : [['rascunho', 'Rascunhos'], ['expedido', 'Expedidos'], ['cancelado', 'Cancelados']]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Selecao>
          <Selecao className="w-28" aria-label="Ano" value={ano} onChange={(e) => setAno(e.target.value)}>
            <option value="">Todos</option>
            {anos.map((a) => <option key={a}>{a}</option>)}
          </Selecao>
        </div>
      }
    >
      {carregando && !dados ? (
        <Carregando />
      ) : !dados?.itens.length ? (
        <Vazio
          icone={rec ? <Inbox className="size-8" /> : <Mail className="size-8" />}
          titulo="Nenhum documento"
          texto={rec ? 'Registre ofícios e comunicados que chegarem e guarde o PDF. Eles podem ser levados à ata e respondidos daqui.' : 'Crie ofícios ao Presbitério, requerimentos e comunicados a partir de um modelo ou de uma ata.'}
          acao={<Botao onClick={aoNovo}>{rec ? 'Registrar recebido' : 'Novo documento'}</Botao>}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-400 uppercase">
                <th className="py-2 pr-3 font-medium">{rec ? 'Recebido em' : 'Número'}</th>
                <th className="py-2 pr-3 font-medium">Assunto</th>
                <th className="py-2 pr-3 font-medium">{rec ? 'De' : 'Para'}</th>
                <th className="py-2 pr-3 font-medium">Situação</th>
                <th className="py-2 font-medium"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {dados.itens.map((d) => {
                const vencido = d.status === 'pendente' && !!d.prazo && d.prazo < hoje();
                const abrir = 'text-left font-medium text-white hover:text-ouro-300';
                return (
                  <tr key={d.id} className="border-b border-carvao-700/50 align-top">
                    <td className="py-2.5 pr-3 text-xs whitespace-nowrap text-chumbo-300">{rec ? dataBR(d.data) : <>{numeroDe(d)}<span className="block text-chumbo-400">{dataBR(d.data)}</span></>}</td>
                    <td className="py-2.5 pr-3">
                      {rec ? <button type="button" className={abrir} onClick={() => aoAbrir(d.id)}>{d.assunto}</button> : <Link className={abrir} to={`/oficios/${d.id}`}>{d.assunto || 'Sem assunto'}</Link>}
                      <span className="mt-0.5 flex flex-wrap gap-3 text-[11px] text-chumbo-400">
                        {d.ata_numero && <span>Ata nº {d.ata_numero}</span>}
                        {!!d.anexos && <span className="inline-flex items-center gap-1"><Paperclip aria-hidden className="size-3" />{d.anexos} {d.anexos === 1 ? 'arquivo' : 'arquivos'}</span>}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-chumbo-300">{d.correspondente || '—'}</td>
                    <td className="py-2.5 pr-3">
                      <Selo tom={TOM[d.status]}>{d.status}</Selo>
                      {d.status === 'pendente' && d.prazo && <span className={cx('mt-1 block text-[11px]', vencido ? 'text-red-300' : 'text-chumbo-400')}>{vencido ? 'venceu em' : 'até'} {dataBR(d.prazo)}</span>}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {!rec && <Link to={`/imprimir/oficio/${d.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs text-chumbo-300 hover:bg-carvao-700 hover:text-white">{d.status === 'rascunho' ? <FilePen aria-hidden className="size-3.5" /> : <Printer aria-hidden className="size-3.5" />} {d.status === 'rascunho' ? 'Prévia' : 'PDF'}</Link>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Cartao>
  );
}

// ---------------------------------------------------------------- novo documento
interface ModeloOficio { id: string; rotulo: string; descricao: string; pedeAta: boolean }
interface AtaOpcao { id: number; numero: number; data: string; frase: string; itens: { titulo: string; resolucoes: string[] }[] }

function NovoDocumento({ aoFechar }: { aoFechar: () => void }) {
  const nav = useNavigate();
  const toast = useToast();
  const { dados: m } = useDados<{ modelos: ModeloOficio[] }>('/correspondencias/modelos');
  const { dados: atas } = useDados<AtaOpcao[]>('/correspondencias/atas');
  const [modelo, setModelo] = useState('presbiterio');
  const [ataId, setAtaId] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [criando, setCriando] = useState(false);
  const def = m?.modelos.find((x) => x.id === modelo);
  const ata = atas?.find((a) => String(a.id) === ataId);
  const criar = async () => {
    setCriando(true);
    try {
      const { id } = await api.post<{ id: number }>('/correspondencias', { modelo, ...(def?.pedeAta && ata ? { ata_id: ata.id, resolucoes: sel } : {}) });
      nav(`/oficios/${id}`);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
      setCriando(false);
    }
  };
  return (
    <Dialogo aberto aoFechar={aoFechar} titulo="Novo documento" subtitulo="O texto do modelo pode ser todo ajustado depois." largura="max-w-2xl"
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={criando} disabled={!def} onClick={criar}>Criar rascunho</Botao></>}>
      {!m ? <Carregando /> : (
        <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Modelos">
          {m.modelos.map((x) => (
            <button key={x.id} type="button" aria-pressed={x.id === modelo} onClick={() => setModelo(x.id)} className={cx('rounded-lg border p-3 text-left transition-colors', x.id === modelo ? 'border-ouro-500 bg-ouro-900/20' : 'border-carvao-700 bg-carvao-900/40 hover:border-chumbo-600')}>
              <span className="block text-sm font-medium text-white">{x.rotulo}</span>
              <span className="mt-1 block text-xs text-chumbo-400">{x.descricao}</span>
            </button>
          ))}
        </div>
      )}
      {def?.pedeAta && (
        <div className="mt-5 space-y-3">
          <Campo rotulo="Ata em que foi resolvido (opcional)" dica={atas && !atas.length ? 'Ainda não há ata lavrada no Rol: complete os dados da ata no texto.' : 'O número da ata, as folhas e o livro entram no texto.'}>
            <Selecao value={ataId} onChange={(e) => { setAtaId(e.target.value); setSel([]); }}>
              <option value="">Preencher à mão</option>
              {atas?.map((a) => <option key={a.id} value={a.id}>Ata nº {a.numero} — {dataBR(a.data)}</option>)}
            </Selecao>
          </Campo>
          {ata && !ata.itens.length && <p className="text-xs text-chumbo-400">Esta ata não tem resoluções separadas por assunto.</p>}
          {ata && !!ata.itens.length && (
            <div className="max-h-56 space-y-3 overflow-y-auto rounded-md border border-carvao-700 p-3">
              <p className="text-xs text-chumbo-400">Marque as resoluções que entram no ofício.</p>
              {ata.itens.map((i, k) => (
                <div key={k} className="space-y-1.5">
                  <p className="text-xs font-medium text-chumbo-200">{i.titulo}</p>
                  {i.resolucoes.map((r) => <Caixa key={r} rotulo={r} checked={sel.includes(r)} onChange={(v) => setSel(v ? [...sel, r] : sel.filter((x) => x !== r))} />)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Dialogo>
  );
}

// ---------------------------------------------------------------- papel timbrado
/** Reduz o logotipo e devolve um PNG leve (ele acompanha o arquivo da igreja). */
async function lerLogo(f: File): Promise<string> {
  const url = await new Promise<string>((ok, erro) => {
    const l = new FileReader();
    l.onload = () => ok(String(l.result));
    l.onerror = () => erro(new Error('Não foi possível ler a imagem.'));
    l.readAsDataURL(f);
  });
  const img = new Image();
  await new Promise((ok, erro) => {
    img.onload = ok;
    img.onerror = () => erro(new Error('Imagem não reconhecida. Use PNG ou JPG.'));
    img.src = url;
  });
  for (const max of [700, 500, 350, 220]) {
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k));
    c.height = Math.max(1, Math.round(img.height * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const png = c.toDataURL('image/png');
    if (png.length < 380_000) return png;
  }
  throw new Error('A imagem ficou grande demais. Tente um logotipo mais simples.');
}

const EXEMPLO: Pick<Oficio, 'especie' | 'numero' | 'ano' | 'data' | 'assunto' | 'correspondente' | 'dados'> = {
  especie: 'oficio', numero: 1, ano: new Date().getFullYear(), data: hoje(), assunto: 'Exemplo de papel timbrado', correspondente: 'Presbitério Exemplo',
  dados: { tratamento: 'Ao', vocativo: 'Colendo Concílio,', introducao: 'Este texto mostra como ficam os documentos com o papel timbrado da igreja.', fecho: 'Atenciosamente,', assinantes: [{ nome: 'Nome de quem assina', cargo: 'Secretário do Conselho' }] },
};

function PapelTimbrado() {
  const toast = useToast();
  const { recarregar } = useApp();
  const { dados, erro } = useDados<{ igreja: IgrejaTimbre; timbre: Timbre }>('/correspondencias/timbre');
  const [t, setT] = useState<Timbre | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (dados) setT((a) => a ?? { modelo: 'completo', fonte: 'arial', organizada: true, ...dados.timbre });
  }, [dados]);
  const exemplo = useMemo(() => ({ ...EXEMPLO, dados: { ...EXEMPLO.dados, cidade: dados?.igreja.cidade ?? '' } }), [dados]);
  if (erro) return <FalhaCarga erro={erro} />;
  if (!dados || !t) return <Carregando />;
  const salvar = async () => {
    setSalvando(true);
    try {
      await api.put('/correspondencias/timbre', t);
      toast('ok', 'Papel timbrado salvo.');
      recarregar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[22rem_1fr]">
      <Cartao titulo="Papel timbrado" subtitulo="Vale para todos os documentos desta área.">
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-chumbo-300">Logotipo da igreja</p>
            <div className="flex items-center gap-3">
              {t.logo && <img src={t.logo} alt="Logotipo atual" className="h-14 max-w-28 rounded bg-white object-contain p-1" />}
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-chumbo-600 px-3 text-sm text-chumbo-200 focus-within:outline-2 focus-within:outline-ouro-500 hover:bg-carvao-700">
                <Upload aria-hidden className="size-4" /> {t.logo ? 'Trocar' : 'Escolher imagem'}
                <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    setT({ ...t, logo: await lerLogo(f) });
                  } catch (x) {
                    toast('erro', (x as Error).message);
                  }
                }} />
              </label>
              {t.logo && <Botao tamanho="sm" variante="fantasma" aria-label="Remover logotipo" onClick={() => setT({ ...t, logo: null })}><Trash2 className="size-3.5" /></Botao>}
            </div>
          </div>
          <Campo rotulo="Modelo">
            <Selecao value={t.modelo} onChange={(e) => setT({ ...t, modelo: e.target.value as Timbre['modelo'] })}>
              <option value="completo">Dados da igreja no cabeçalho</option>
              <option value="simples">Logotipo à direita, dados no rodapé</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Fonte">
            <Selecao value={t.fonte} onChange={(e) => setT({ ...t, fonte: e.target.value as Timbre['fonte'] })}>
              <option value="arial">Arial</option>
              <option value="times">Times New Roman</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Linha extra (opcional)"><Entrada value={t.linha ?? ''} onChange={(e) => setT({ ...t, linha: e.target.value })} placeholder="Secretaria do Conselho" /></Campo>
          {dados.igreja.data_organizacao && t.modelo === 'completo' && <Caixa rotulo="Mostrar a data de organização" checked={t.organizada !== false} onChange={(v) => setT({ ...t, organizada: v })} />}
          <p className="text-xs text-chumbo-400">Endereço, telefone, e-mail e CNPJ vêm de <Link to="/configuracoes" className="text-ouro-300 underline hover:text-ouro-200">Configurações</Link> e do <Link to="/relatorio-anual" className="text-ouro-300 underline hover:text-ouro-200">Relatório ao Presbitério</Link> (Identificação).</p>
          <Botao variante="primario" carregando={salvando} onClick={salvar}>Salvar papel timbrado</Botao>
        </div>
      </Cartao>
      <div className="overflow-x-auto rounded-xl border border-carvao-700 bg-[#3a3b3d] p-6" role="region" aria-label="Prévia do papel timbrado" tabIndex={0}>
        <PapelOficio o={exemplo} igreja={dados.igreja} timbre={t} previa />
      </div>
    </div>
  );
}
