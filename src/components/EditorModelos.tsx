// Modelos de texto (cartas, certidões, atas e termos): os padrões do Rol e os da própria igreja.
// Os padrões não se editam — duplicam-se. Campos entre chaves duplas são preenchidos na emissão.

import { useEffect, useState } from 'react';
import { Copy, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import type { Modelo } from '../lib/tiposDocs';
import { AreaTexto, Botao, Caixa, Campo, Cartao, Carregando, Dialogo, Entrada, Selecao, Selo } from './ui';

interface Resposta {
  modelos: Modelo[];
  tipos: Record<string, { rotulo: string }>;
  campos: Record<string, string>;
}

export function EditorModelos({ categoria }: { categoria: 'documento' | 'ata' }) {
  const toast = useToast();
  const { dados, recarregar } = useDados<Resposta>(`/documentos/modelos?categoria=${categoria}`);
  const [edit, setEdit] = useState<(Partial<Modelo> & { padrao: boolean }) | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [visto, setVisto] = useState<Modelo | null>(null);

  useEffect(() => setVisto(null), [categoria]);
  if (!dados) return <Carregando />;

  const salvar = async () => {
    if (!edit) return;
    setSalvando(true);
    try {
      const corpo = { categoria, tipo: edit.tipo, nome: edit.nome, corpo: edit.corpo, padrao: edit.padrao };
      if (typeof edit.id === 'number') await api.put(`/documentos/modelos/${edit.id}`, corpo);
      else await api.post('/documentos/modelos', corpo);
      toast('ok', 'Modelo salvo.');
      setEdit(null);
      recarregar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  const excluir = async (m: Modelo) => {
    await api.del(`/documentos/modelos/${m.id}`);
    toast('ok', 'Modelo excluído.');
    recarregar();
  };
  const inserir = (campo: string) => {
    const el = document.getElementById('corpo-modelo') as HTMLTextAreaElement | null;
    if (!el || !edit) return;
    const marca = `{{${campo}}}`;
    const ini = el.selectionStart ?? edit.corpo?.length ?? 0;
    const fim = el.selectionEnd ?? ini;
    const novo = (edit.corpo ?? '').slice(0, ini) + marca + (edit.corpo ?? '').slice(fim);
    setEdit({ ...edit, corpo: novo });
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(ini + marca.length, ini + marca.length);
    }, 0);
  };

  const porTipo = Object.keys(dados.tipos).map((t) => ({ tipo: t, rotulo: dados.tipos[t].rotulo, modelos: dados.modelos.filter((m) => m.tipo === t) }));
  return (
    <div className="space-y-4">
      <p className="text-sm text-chumbo-400">
        {categoria === 'ata'
          ? 'O modelo padrão segue o Regulamento para Confecção de Atas dos Concílios da IPB (parágrafo único, notas de rodapé obrigatórias, termos conforme o art. 3º). Duplique-o para criar o modelo da sua igreja.'
          : 'Os modelos padrão seguem a praxe da IPB. Duplique um deles para ajustar o texto ao costume da sua igreja; marque como padrão para usá-lo sempre.'}
      </p>
      {porTipo.map((g) => (
        <Cartao key={g.tipo} titulo={g.rotulo}>
          <ul className="divide-y divide-carvao-700">
            {g.modelos.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-chumbo-200">{m.nome}</p>
                  <p className="text-[11px] text-chumbo-500">{m.embutido ? 'Modelo do Rol' : 'Modelo da igreja'}</p>
                </div>
                {m.padrao && <Selo tom="ouro"><Star className="size-3" /> em uso</Selo>}
                <Botao tamanho="sm" variante="fantasma" onClick={() => setVisto(m)}>Ver</Botao>
                <Botao tamanho="sm" variante="fantasma" onClick={() => setEdit({ tipo: m.tipo, nome: `${m.nome.replace(/ \(padrão\)$/, '')} (da igreja)`, corpo: m.corpo, padrao: true })}><Copy className="size-3.5" /> Duplicar</Botao>
                {!m.embutido && (
                  <>
                    <Botao tamanho="sm" variante="fantasma" onClick={() => setEdit({ ...m })}><Pencil className="size-3.5" /> Editar</Botao>
                    <Botao tamanho="sm" variante="fantasma" onClick={() => excluir(m)} aria-label="Excluir modelo"><Trash2 className="size-3.5" /></Botao>
                  </>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <Botao tamanho="sm" onClick={() => setEdit({ tipo: g.tipo, nome: '', corpo: g.modelos[0]?.corpo ?? '', padrao: false })}><Plus className="size-3.5" /> Novo modelo</Botao>
          </div>
        </Cartao>
      ))}

      <Dialogo aberto={!!visto} aoFechar={() => setVisto(null)} titulo={visto?.nome ?? ''} largura="max-w-3xl">
        <pre className="font-serif text-[15px] leading-relaxed whitespace-pre-wrap text-chumbo-200">{visto?.corpo}</pre>
      </Dialogo>

      <Dialogo
        aberto={!!edit}
        aoFechar={() => setEdit(null)}
        titulo={typeof edit?.id === 'number' ? 'Editar modelo' : 'Novo modelo'}
        subtitulo={edit?.tipo ? dados.tipos[edit.tipo]?.rotulo : undefined}
        largura="max-w-5xl"
        rodape={<><Botao variante="fantasma" onClick={() => setEdit(null)}>Cancelar</Botao><Botao variante="primario" carregando={salvando} onClick={salvar}>Salvar modelo</Botao></>}
      >
        {edit && (
          <div className="grid gap-5 lg:grid-cols-[1fr_17rem]">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Campo rotulo="Nome do modelo" obrigatorio><Entrada value={edit.nome ?? ''} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} /></Campo>
                <Campo rotulo="Tipo">
                  <Selecao value={edit.tipo} onChange={(e) => setEdit({ ...edit, tipo: e.target.value })}>
                    {Object.entries(dados.tipos).map(([k, t]) => <option key={k} value={k}>{t.rotulo}</option>)}
                  </Selecao>
                </Campo>
              </div>
              <Campo rotulo="Texto" dica={categoria === 'ata' ? 'Atas: mantenha um único parágrafo. {{^inicio}}, {{^presencas}}, {{^ata_anterior}} e {{^encerramento}} marcam as notas de rodapé obrigatórias; {{itens}} recebe os assuntos.' : 'Linha em branco separa parágrafos.'}>
                <AreaTexto id="corpo-modelo" rows={20} value={edit.corpo ?? ''} onChange={(e) => setEdit({ ...edit, corpo: e.target.value })} className="font-serif text-[15px] leading-relaxed" />
              </Campo>
              <Caixa rotulo="Usar este modelo por padrão" checked={edit.padrao} onChange={(v) => setEdit({ ...edit, padrao: v })} />
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-chumbo-300">Campos (clique para inserir)</p>
              <div className="max-h-[56vh] space-y-1 overflow-y-auto pr-1">
                {Object.entries(dados.campos).map(([k, d]) => k.includes(',') ? (
                  <p key={k} className="rounded-md border border-dashed border-carvao-700 px-2 py-1.5 text-[11px] text-chumbo-400"><span className="font-mono text-ouro-300/80">{k.split(', ').map((x) => `{{${x}}}`).join(' ')}</span><span className="block">{d}</span></p>
                ) : (
                  <button key={k} onClick={() => inserir(k)} className="block w-full rounded-md border border-carvao-700 px-2 py-1.5 text-left hover:border-ouro-600/60 hover:bg-carvao-750">
                    <span className="font-mono text-[11px] text-ouro-300">{`{{${k}}}`}</span>
                    <span className="block text-[11px] text-chumbo-400">{d}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </Dialogo>
    </div>
  );
}
