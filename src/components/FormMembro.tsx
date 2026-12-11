import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiErro } from '../lib/api';
import { useApp, useDados, useToast } from '../lib/contexto';
import type { Familia, Opcao, Pessoa } from '../lib/tipos';
import { hoje } from '../lib/formato';
import { AreaTexto, Botao, Caixa, Campo, Dialogo, Entrada, Selecao, Selo, cx } from './ui';
import { FamiliaEditor, familiaInicial, familiaParaEnvio, problemasFamilia, type EstadoFamilia } from './FamiliaEditor';

type Form = Partial<Record<keyof Pessoa, string | number | boolean | null>>;

const VAZIO: Form = { civilmente_capaz: 1 };

function idadeEm(nasc?: string | null, ref = hoje()) {
  if (!nasc) return null;
  const [ny, nm, nd] = nasc.split('-').map(Number);
  const [ry, rm, rd] = ref.split('-').map(Number);
  let a = ry - ny;
  if (rm < nm || (rm === nm && rd < nd)) a--;
  return a;
}

export function FormMembro({
  aberto, aoFechar, pessoa, familia, aoSalvar, apenasCadastro = false,
}: {
  aberto: boolean;
  aoFechar: () => void;
  pessoa?: Pessoa | null;
  familia?: Familia | null;
  aoSalvar: (id: number) => void;
  /** Novo cadastro sem recepção (frequentador, familiar…). */
  apenasCadastro?: boolean;
}) {
  const { catalogo } = useApp();
  const toast = useToast();
  const { dados: opcoes } = useDados<Opcao[]>(aberto ? '/membros/opcoes' : null);
  const [f, setF] = useState<Form>(VAZIO);
  const [adm, setAdm] = useState<Record<string, string>>({ tipo: '', data: hoje() });
  const [salvando, setSalvando] = useState(false);
  const [fam, setFam] = useState<EstadoFamilia>(() => familiaInicial());
  const [semVinculo, setSemVinculo] = useState(apenasCadastro);
  const [concluir, setConcluir] = useState(true);
  const edicao = !!pessoa;
  const emAberto = !!pessoa?.cadastro_aberto;

  useEffect(() => {
    if (!aberto) return;
    setF(pessoa ? { ...pessoa } : VAZIO);
    setAdm({ tipo: '', data: hoje() });
    setFam(familiaInicial(familia));
    setSemVinculo(apenasCadastro);
    setConcluir(true);
  }, [aberto, pessoa, familia, apenasCadastro]);
  const problemas = problemasFamilia(fam);

  const set = (k: keyof Pessoa) => (v: string | number | null) => setF((x) => ({ ...x, [k]: v }));
  const txt = (k: keyof Pessoa) => ({ value: (f[k] as string) ?? '', onChange: (e: { target: { value: string } }) => set(k)(e.target.value) });

  const idade = idadeEm(f.nascimento as string, adm.data || hoje());
  const admissoes = useMemo(() => Object.entries(catalogo?.tipos ?? {}).filter(([, t]) => t.grupo === 'admissao'), [catalogo]);
  const tipoAdm = adm.tipo ? catalogo?.tipos[adm.tipo] : null;
  const casado = ['casado', 'uniao_estavel'].includes((f.estado_civil as string) ?? '');

  const salvar = async () => {
    setSalvando(true);
    try {
      const familiaEnvio = familiaParaEnvio(fam);
      if (edicao) {
        await api.put(`/membros/${pessoa!.id}`, { pessoa: f, familia: familiaEnvio, concluirCadastro: emAberto && concluir });
        toast('ok', emAberto && concluir ? 'Cadastro completado.' : 'Ficha atualizada.');
        aoSalvar(pessoa!.id);
      } else if (semVinculo) {
        const r = await api.post<{ id: number }>('/membros', { pessoa: f, semVinculo: true, familia: familiaEnvio });
        toast('ok', 'Pessoa cadastrada (sem vínculo de membro).');
        aoSalvar(r.id);
      } else {
        const r = await api.post<{ id: number }>('/membros', { pessoa: f, admissao: adm, familia: familiaEnvio });
        toast('ok', 'Membro recebido e arrolado.');
        aoSalvar(r.id);
      }
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      largura="max-w-3xl"
      titulo={edicao ? (emAberto ? 'Completar cadastro' : 'Editar dados cadastrais') : semVinculo ? 'Cadastrar pessoa' : 'Receber novo membro'}
      subtitulo={
        edicao
          ? 'A situação eclesiástica não é editada aqui: ela decorre das movimentações registradas.'
          : semVinculo
            ? 'Cadastro sem recepção (frequentador, familiar, criança…). A recepção como membro é registrada depois, na ficha.'
            : 'O cadastro e a forma de recepção são gravados juntos, abrindo o histórico do membro.'
      }
      rodape={
        <>
          {problemas.length > 0 && <span className="mr-auto text-xs text-amber-300">{problemas[0]}</span>}
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} carregando={salvando} disabled={!f.nome || problemas.length > 0 || (!edicao && !semVinculo && (!adm.tipo || !adm.data))}>
            {edicao ? (emAberto && concluir ? 'Salvar e concluir cadastro' : 'Salvar alterações') : semVinculo ? 'Cadastrar' : 'Receber e arrolar'}
          </Botao>
        </>
      }
    >
      <div className="space-y-7">
        {!edicao && (
          <div className="grid grid-cols-2 gap-2">
            {[
              [false, 'Receber como membro', 'Registra a recepção (CI art. 16–17) e arrola.'],
              [true, 'Apenas cadastrar', 'Sem vínculo de membro: frequentador, familiar, criança…'],
            ].map(([v, t, d]) => (
              <button
                key={String(v)}
                type="button"
                onClick={() => setSemVinculo(v as boolean)}
                className={cx('rounded-lg border p-3 text-left transition-colors', semVinculo === v ? 'border-ouro-500/60 bg-ouro-900/30' : 'border-carvao-700 hover:border-chumbo-600')}
              >
                <p className={cx('text-sm font-medium', semVinculo === v ? 'text-ouro-300' : 'text-chumbo-200')}>{t as string}</p>
                <p className="mt-0.5 text-[11px] text-chumbo-500">{d as string}</p>
              </button>
            ))}
          </div>
        )}
        {edicao && emAberto && (
          <div className="rounded-lg border border-dashed border-ouro-600/40 bg-ouro-900/10 p-3">
            <Caixa
              rotulo="Concluir o cadastro em aberto ao salvar"
              checked={concluir}
              onChange={setConcluir}
              dica="Esta pessoa foi citada no cadastro de um familiar e ainda tem só dados parciais. Desmarque se ainda faltar informação."
            />
          </div>
        )}
        {!edicao && !semVinculo && (
          <Secao titulo="Recepção" nota="CI art. 16–17">
            <Campo rotulo="Forma de recepção" obrigatorio className="col-span-2" dica={tipoAdm?.descricao ?? (tipoAdm ? tipoAdm.base : undefined)}>
              <Selecao value={adm.tipo} onChange={(e) => setAdm({ ...adm, tipo: e.target.value })}>
                <option value="">Selecione…</option>
                <optgroup label="Membros comungantes (CI art. 16)">
                  {admissoes.filter(([k, t]) => t.rol === 'comungante' && k !== 'restauracao').map(([k, t]) => <option key={k} value={k}>{t.rotulo}</option>)}
                </optgroup>
                <optgroup label="Membros não comungantes (CI art. 17)">
                  {admissoes.filter(([, t]) => t.rol === 'nao_comungante').map(([k, t]) => (
                    <option key={k} value={k} disabled={idade != null && idade >= 18}>{t.rotulo}{idade != null && idade >= 18 ? ' — apenas menores' : ''}</option>
                  ))}
                </optgroup>
              </Selecao>
            </Campo>
            <Campo rotulo="Data da recepção" obrigatorio>
              <Entrada type="date" max={hoje()} value={adm.data} onChange={(e) => setAdm({ ...adm, data: e.target.value })} />
            </Campo>
            <div className="flex items-end pb-2">
              {tipoAdm && <Selo tom={tipoAdm.rol === 'comungante' ? 'ouro' : 'info'}>Será arrolado como {tipoAdm.rol === 'comungante' ? 'comungante' : 'não comungante'}</Selo>}
            </div>
            {tipoAdm?.campos.includes('igreja_relacionada') && (
              <Campo rotulo="Igreja de origem" obrigatorio={tipoAdm.obrigatorios?.includes('igreja_relacionada')} className="col-span-2">
                <Entrada value={adm.igreja_relacionada ?? ''} onChange={(e) => setAdm({ ...adm, igreja_relacionada: e.target.value })} placeholder="Ex.: Igreja Presbiteriana de …" />
              </Campo>
            )}
            {tipoAdm?.campos.includes('data_documento') && (
              <Campo rotulo="Data de expedição da carta" dica="Válida por 6 meses (CI art. 21)">
                <Entrada type="date" max={hoje()} value={adm.data_documento ?? ''} onChange={(e) => setAdm({ ...adm, data_documento: e.target.value })} />
              </Campo>
            )}
            <Campo rotulo="Referência em ata" className={tipoAdm?.campos.includes('data_documento') ? '' : 'col-span-2'}>
              <Entrada value={adm.ata_referencia ?? ''} onChange={(e) => setAdm({ ...adm, ata_referencia: e.target.value })} placeholder="Ata nº / data da reunião do Conselho" />
            </Campo>
          </Secao>
        )}

        <Secao titulo="Identificação">
          <Campo rotulo="Nome completo" obrigatorio className="col-span-2">
            <Entrada {...txt('nome')} autoComplete="off" />
          </Campo>
          <Campo rotulo="Data de nascimento" dica={idade != null ? `${idade} anos` : 'Necessária para assembleias e aniversários'}>
            <Entrada type="date" max={hoje()} {...txt('nascimento')} />
          </Campo>
          <Campo rotulo="Gênero">
            <Selecao {...txt('genero')}>
              <option value="">—</option>
              <option value="M">Masculino</option>
              <option value="F">Feminino</option>
            </Selecao>
          </Campo>
          <div className="col-span-2">
            <Caixa
              rotulo="Civilmente capaz"
              checked={!!Number(f.civilmente_capaz ?? 1)}
              onChange={(v) => set('civilmente_capaz')(v ? 1 : 0)}
              dica="Desmarque em caso de incapacidade civil declarada. Exigido para ser votado e para deliberações patrimoniais (CI art. 9 §2; 13 §1)."
            />
          </div>
        </Secao>

        <Secao titulo="Estado civil">
          <Campo rotulo="Estado civil">
            <Selecao {...txt('estado_civil')}>
              <option value="">—</option>
              <option value="solteiro">Solteiro(a)</option>
              <option value="casado">Casado(a)</option>
              <option value="uniao_estavel">União estável</option>
              <option value="viuvo">Viúvo(a)</option>
              <option value="divorciado">Divorciado(a)</option>
              <option value="separado">Separado(a)</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Data do casamento" dica="Usada no calendário de bodas">
            <Entrada type="date" max={hoje()} {...txt('data_casamento')} disabled={!casado && !f.data_casamento} />
          </Campo>
        </Secao>

        <Secao titulo="Família" nota="cônjuge, pais e filhos — cadastrados juntos ou em aberto">
          <div className="col-span-2 md:col-span-4">
            <FamiliaEditor valor={fam} aoMudar={setFam} opcoes={opcoes} proprioId={pessoa?.id} />
          </div>
        </Secao>

        <Secao titulo="Contato e endereço">
          <Campo rotulo="Telefone"><Entrada {...txt('telefone')} placeholder="(00) 00000-0000" /></Campo>
          <Campo rotulo="Telefone 2"><Entrada {...txt('telefone2')} /></Campo>
          <Campo rotulo="E-mail" className="col-span-2"><Entrada type="email" {...txt('email')} /></Campo>
          <div className="col-span-2">
            <Caixa
              rotulo="Não deseja receber comunicados da igreja"
              checked={!!Number(f.nao_comunicar ?? 0)}
              onChange={(v) => set('nao_comunicar')(v ? 1 : 0)}
              dica="A pessoa fica fora da Lista para comunicação (LGPD art. 18). Continua no rol normalmente."
            />
          </div>
          <Campo rotulo="Logradouro" className="col-span-2"><Entrada {...txt('logradouro')} /></Campo>
          <Campo rotulo="Número"><Entrada {...txt('numero')} /></Campo>
          <Campo rotulo="Complemento"><Entrada {...txt('complemento')} /></Campo>
          <Campo rotulo="Bairro"><Entrada {...txt('bairro')} /></Campo>
          <Campo rotulo="CEP"><Entrada {...txt('cep')} /></Campo>
          <Campo rotulo="Cidade"><Entrada {...txt('cidade')} /></Campo>
          <Campo rotulo="UF"><Entrada maxLength={2} {...txt('uf')} /></Campo>
          <Campo rotulo="Congregação" className="col-span-2" dica="Deixe em branco para membros da sede (base do quórum — EST art. 19 §1)">
            <Entrada {...txt('congregacao')} list="congregacoes" />
          </Campo>
        </Secao>

        <Secao titulo="Batismo">
          <Campo rotulo="Batizado na">
            <Selecao {...txt('batismo_tipo')}>
              <option value="">—</option>
              <option value="infancia">Infância</option>
              <option value="adulto">Idade adulta</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Data do batismo"><Entrada type="date" max={hoje()} {...txt('batismo_data')} /></Campo>
          <Campo rotulo="Igreja do batismo"><Entrada {...txt('batismo_igreja')} /></Campo>
          <Campo rotulo="Oficiante"><Entrada {...txt('batismo_oficiante')} /></Campo>
        </Secao>

        <Secao titulo="Observações">
          <Campo rotulo="Notas pastorais/administrativas" className="col-span-2 md:col-span-4">
            <AreaTexto {...txt('observacoes')} rows={3} />
          </Campo>
        </Secao>
      </div>
    </Dialogo>
  );
}

function Secao({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 flex w-full items-center gap-3">
        <span className="font-display text-lg text-ouro-300">{titulo}</span>
        {nota && <span className="text-[11px] text-chumbo-500">{nota}</span>}
        <span className="h-px flex-1 bg-carvao-700" />
      </legend>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 md:grid-cols-4">{children}</div>
    </fieldset>
  );
}
