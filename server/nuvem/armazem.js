// O que o Rol guarda na nuvem (Cloud Firestore) — sempre JÁ CIFRADO no computador:
//
//   igrejas/{gid}                 quem tem acesso (membros, convites) e a versão atual
//   igrejas/{gid}/partes/{n}      o arquivo cifrado da igreja, em pedaços (máx. 750 KB cada)
//   igrejas/{gid}/anexos/{a}      um arquivo anexado (tamanho e resumo), com os pedaços em partes/{n};
//                                 enviado uma vez só e baixado quando alguém o abre
//   igrejas/{gid}/uso/anexos      quanto os anexos ocupam (as regras não deixam passar do teto)
//   igrejas/{gid}/presenca/{id}   quem está com a igreja aberta agora (nome e área da tela)
//   igrejas/{gid}/cadastros/{id}  caixa de entrada do formulário online (cadastros cifrados)
//   formularios/{gid}             dados públicos do formulário: nome da igreja e chave pública
//
// As regras de segurança (firestore.rules) garantem que só as contas com acesso leem e gravam
// cada igreja, e que a caixa de entrada só aceita cadastros cifrados para aquela igreja.

import { ErroNuvem } from './http.js';

export const TAM_PARTE = 750_000;
export const MAX_PARTES = 9; // ~6,7 MB (um envio ao Firestore aceita até 10 MiB)

/** Pedaços de um anexo por gravação: envios menores resistem melhor a internet lenta. */
const PARTES_POR_ENVIO = 2;
export const partesDe = (tamanho) => Math.max(1, Math.ceil(tamanho / TAM_PARTE));

export function fatiar(bytes) {
  const partes = [];
  for (let i = 0; i < bytes.length; i += TAM_PARTE) partes.push(bytes.subarray(i, i + TAM_PARTE));
  if (!partes.length) partes.push(Buffer.alloc(0));
  if (partes.length > MAX_PARTES) {
    throw new ErroNuvem(`O arquivo desta igreja (${(bytes.length / 1e6).toFixed(1)} MB) passou do limite da sincronização (${((TAM_PARTE * MAX_PARTES) / 1e6).toFixed(1)} MB).`, {
      status: 413,
      codigo: 'GRANDE_DEMAIS',
    });
  }
  return partes;
}

const resumo = (d) => ({
  gid: d.id,
  nome: d.dados.nome,
  dono: d.dados.dono,
  membros: d.dados.membros || {},
  convites: d.dados.convites || [],
  versao: d.dados.versao,
  tamanho: d.dados.tamanho,
  sha256: d.dados.sha256,
  partes: d.dados.partes,
  atualizado_por: d.dados.atualizado_por,
  atualizado_uid: d.dados.atualizado_uid,
  atualizado_em: d.dados.atualizado_em,
  updateTime: d.updateTime,
});

/** Armazém sobre o Firestore (REST). */
export function criarArmazem(fs) {
  const caminhoIgreja = (gid) => `igrejas/${gid}`;

  async function lerOuFalhar(gid) {
    const d = await fs.ler(caminhoIgreja(gid));
    if (!d) throw new ErroNuvem('Esta igreja não está mais na nuvem.', { status: 404, codigo: 'REMOVIDA' });
    return resumo(d);
  }

  /** Soma (ou tira) um anexo do total da igreja, na mesma gravação em que ele entra (ou sai). */
  async function mudarUso(gid, arquivo, diferenca, escritas) {
    const uso = `${caminhoIgreja(gid)}/uso/anexos`;
    for (let tentativa = 0; ; tentativa++) {
      const d = await fs.ler(uso);
      try {
        await fs.gravar([
          ...escritas,
          { atualizar: uso, campos: { bytes: (d?.dados.bytes ?? 0) + diferenca, ultimo: arquivo }, precondicao: d ? { updateTime: d.updateTime } : { existe: false } },
        ]);
        return;
      } catch (e) {
        // Outro computador mexeu no total ao mesmo tempo: lê de novo e repete.
        if (tentativa >= 2 || !['CONFLITO', 'SEM_PERMISSAO'].includes(e?.codigo)) throw e;
        const agora = await fs.ler(uso);
        if (agora?.updateTime === d?.updateTime) throw e;
      }
    }
  }

  return {
    async minhasIgrejas(uid) {
      return (await fs.consultar('igrejas', [['membros_uids', 'ARRAY_CONTAINS', uid]])).map(resumo);
    },

    async convites(email) {
      return (await fs.consultar('igrejas', [['convites', 'ARRAY_CONTAINS', email]])).map((d) => {
        const r = resumo(d);
        return { gid: r.gid, nome: r.nome, dono_email: r.membros[r.dono]?.email ?? null };
      });
    },

    async ler(gid) {
      const d = await fs.ler(caminhoIgreja(gid));
      return d ? resumo(d) : null;
    },

    async criar({ gid, nome, uid, email, bytes, sha256, dispositivo }) {
      const partes = fatiar(bytes);
      const r = await fs.gravar([
        {
          atualizar: caminhoIgreja(gid),
          campos: {
            nome, dono: uid, membros: { [uid]: { papel: 'dono', email } }, membros_uids: [uid], convites: [],
            versao: 1, tamanho: bytes.length, sha256, partes: partes.length, atualizado_por: dispositivo, atualizado_uid: uid,
          },
          precondicao: { existe: false },
          horaServidor: ['atualizado_em', 'criado_em'],
        },
        ...partes.map((dados, i) => ({ atualizar: `${caminhoIgreja(gid)}/partes/${i}`, campos: { versao: 1, dados } })),
      ]);
      return { versao: 1, updateTime: r.resultados[0], partes: partes.length };
    },

    /**
     * Envia uma versão nova. `base` é a versão da nuvem de que este computador partiu
     * ({ versao, updateTime, partes }). Se alguém gravou depois, falha com CONFLITO.
     */
    async enviar({ gid, base, bytes, sha256, uid, dispositivo }) {
      const partes = fatiar(bytes);
      const nova = base.versao + 1;
      let r;
      try {
        r = await fs.gravar([
        {
          atualizar: caminhoIgreja(gid),
          campos: { versao: nova, tamanho: bytes.length, sha256, partes: partes.length, atualizado_por: dispositivo, atualizado_uid: uid },
          mascara: ['versao', 'tamanho', 'sha256', 'partes', 'atualizado_por', 'atualizado_uid'],
          precondicao: { updateTime: base.updateTime },
          horaServidor: ['atualizado_em'],
        },
        ...partes.map((dados, i) => ({ atualizar: `${caminhoIgreja(gid)}/partes/${i}`, campos: { versao: nova, dados } })),
        ...Array.from({ length: Math.max(0, (base.partes || 0) - partes.length) }, (_, k) => ({ apagar: `${caminhoIgreja(gid)}/partes/${partes.length + k}` })),
        ]);
      } catch (e) {
        // As regras conferem a versão antes da pré-condição: quando outra pessoa já enviou
        // uma versão nova, a recusa vem como permissão. Se a nuvem mudou, é conflito.
        if (e?.codigo !== 'SEM_PERMISSAO') throw e;
        const atual = await fs.ler(caminhoIgreja(gid)).catch(() => null);
        if (atual && (atual.dados.versao !== base.versao || atual.updateTime !== base.updateTime)) {
          throw new ErroNuvem('Outra pessoa enviou uma versão mais nova.', { status: 409, codigo: 'CONFLITO' });
        }
        throw e;
      }
      return { versao: nova, updateTime: r.resultados[0], partes: partes.length };
    },

    /** Baixa a versão atual, conferindo que todos os pedaços são da mesma versão. */
    async baixar(gid, conferirSha) {
      for (let tentativa = 0; tentativa < 3; tentativa++) {
        const meta = await lerOuFalhar(gid);
        const partes = await Promise.all(Array.from({ length: meta.partes }, (_, i) => fs.ler(`${caminhoIgreja(gid)}/partes/${i}`)));
        if (partes.some((p) => !p || p.dados.versao !== meta.versao)) continue; // alguém gravou no meio: tenta de novo
        const bytes = Buffer.concat(partes.map((p) => p.dados.dados));
        if (conferirSha(bytes) !== meta.sha256) continue;
        return { bytes, meta };
      }
      throw new ErroNuvem('Não foi possível baixar uma versão completa da nuvem. Tente de novo em instantes.', { status: 409, codigo: 'INCOMPLETO' });
    },

    // ------------------------------------------------ acesso
    async convidar(gid, email) {
      const d = await lerOuFalhar(gid);
      if (Object.values(d.membros).some((m) => m.email === email)) throw new ErroNuvem('Esta pessoa já tem acesso.', { status: 409 });
      if (d.convites.includes(email)) return;
      if (d.convites.length >= 10) throw new ErroNuvem('Há convites demais pendentes (máximo 10).', { status: 400 });
      await fs.gravar([{ atualizar: caminhoIgreja(gid), campos: { convites: [...d.convites, email] }, mascara: ['convites'], precondicao: { updateTime: d.updateTime } }]);
    },

    async cancelarConvite(gid, email) {
      const d = await lerOuFalhar(gid);
      await fs.gravar([{ atualizar: caminhoIgreja(gid), campos: { convites: d.convites.filter((e) => e !== email) }, mascara: ['convites'], precondicao: { updateTime: d.updateTime } }]);
    },

    async aceitarConvite(gid, uid, email) {
      const d = await lerOuFalhar(gid);
      const membros = { ...d.membros, [uid]: { papel: 'editor', email } };
      await fs.gravar([
        {
          atualizar: caminhoIgreja(gid),
          campos: { membros, membros_uids: Object.keys(membros), convites: d.convites.filter((e) => e !== email) },
          mascara: ['membros', 'membros_uids', 'convites'],
          precondicao: { updateTime: d.updateTime },
        },
      ]);
    },

    async removerMembro(gid, uidAlvo) {
      const d = await lerOuFalhar(gid);
      if (uidAlvo === d.dono) throw new ErroNuvem('Quem criou a igreja na nuvem não pode ser removido.', { status: 400 });
      const membros = { ...d.membros };
      delete membros[uidAlvo];
      await fs.gravar([{ atualizar: caminhoIgreja(gid), campos: { membros, membros_uids: Object.keys(membros) }, mascara: ['membros', 'membros_uids'], precondicao: { updateTime: d.updateTime } }]);
    },

    /** Apaga a igreja da nuvem (só quem criou): pedaços, caixa de entrada, presença e formulário. */
    async apagar(gid) {
      const d = await lerOuFalhar(gid);
      for (const a of await this.listarAnexos(gid)) await this.apagarAnexo(gid, a.arquivo);
      await fs.gravar([{ apagar: `${caminhoIgreja(gid)}/uso/anexos` }]);
      const extras = [...(await fs.listar(`${caminhoIgreja(gid)}/cadastros`, { limite: 300 })), ...(await fs.listar(`${caminhoIgreja(gid)}/presenca`, { limite: 100 }))];
      await fs.gravar([
        ...Array.from({ length: d.partes || 0 }, (_, i) => ({ apagar: `${caminhoIgreja(gid)}/partes/${i}` })),
        ...extras.map((x) => ({ apagar: x.nome.slice(x.nome.indexOf('/documents/') + 11) })),
        { apagar: `formularios/${gid}` },
      ]);
      await fs.gravar([{ apagar: caminhoIgreja(gid) }]);
    },

    // ------------------------------------------------ anexos
    async listarAnexos(gid) {
      return (await fs.listarTudo(`${caminhoIgreja(gid)}/anexos`)).map((d) => ({ arquivo: d.id, tamanho: d.dados.tamanho, sha256: d.dados.sha256, completo: d.dados.completo, criado_em: d.dados.criado_em }));
    },

    /**
     * Envia um anexo já cifrado. Primeiro reserva o espaço (as regras recusam passar do teto),
     * depois manda os pedaços e, no fim, marca como completo. Interrompido, recomeça de onde dá.
     */
    async enviarAnexo({ gid, arquivo, bytes, sha256, uid }) {
      const caminho = `${caminhoIgreja(gid)}/anexos/${arquivo}`;
      let atual = await fs.ler(caminho);
      if (atual?.dados.completo) return;
      if (atual && atual.dados.sha256 !== sha256) {
        await this.apagarAnexo(gid, arquivo);
        atual = null;
      }
      const partes = partesDe(bytes.length);
      if (!atual) {
        await mudarUso(gid, arquivo, bytes.length, [
          { atualizar: caminho, campos: { tamanho: bytes.length, partes, sha256, completo: false, por: uid }, precondicao: { existe: false }, horaServidor: ['criado_em'] },
        ]);
      }
      for (let i = 0; i < partes; i += PARTES_POR_ENVIO) {
        const lote = [];
        for (let n = i; n < Math.min(partes, i + PARTES_POR_ENVIO); n++) lote.push({ atualizar: `${caminho}/partes/${n}`, campos: { dados: bytes.subarray(n * TAM_PARTE, (n + 1) * TAM_PARTE) } });
        await fs.gravar(lote);
      }
      await fs.gravar([{ atualizar: caminho, campos: { completo: true }, mascara: ['completo'], precondicao: { existe: true } }]);
    },

    /** Bytes cifrados do anexo, ou null se não estiver (inteiro) na nuvem. */
    async baixarAnexo(gid, arquivo, conferirSha) {
      const caminho = `${caminhoIgreja(gid)}/anexos/${arquivo}`;
      const d = await fs.ler(caminho);
      if (!d?.dados.completo) return null;
      const partes = [];
      for (let i = 0; i < d.dados.partes; i++) {
        const p = await fs.ler(`${caminho}/partes/${i}`);
        if (!p) return null;
        partes.push(p.dados.dados);
      }
      const bytes = Buffer.concat(partes);
      return conferirSha(bytes) === d.dados.sha256 ? bytes : null;
    },

    async apagarAnexo(gid, arquivo) {
      const caminho = `${caminhoIgreja(gid)}/anexos/${arquivo}`;
      const d = await fs.ler(caminho);
      if (!d) return;
      await fs.gravar([
        { atualizar: caminho, campos: { completo: false }, mascara: ['completo'], precondicao: { existe: true } },
        ...Array.from({ length: d.dados.partes }, (_, i) => ({ apagar: `${caminho}/partes/${i}` })),
      ]);
      await mudarUso(gid, arquivo, -d.dados.tamanho, [{ apagar: caminho }]);
    },

    // ------------------------------------------------ formulário online
    async publicarFormulario(gid, { nome, chave, impressao, aberto }) {
      await fs.gravar([{ atualizar: `formularios/${gid}`, campos: { nome, chave, impressao, aberto: !!aberto }, horaServidor: ['atualizado_em'] }]);
    },

    async lerFormulario(gid) {
      const d = await fs.ler(`formularios/${gid}`);
      return d ? d.dados : null;
    },

    async listarCadastros(gid) {
      return (await fs.listar(`${caminhoIgreja(gid)}/cadastros`, { limite: 100 })).map((d) => ({ id: d.id, envelope: d.dados }));
    },

    async apagarCadastro(gid, id) {
      await fs.gravar([{ apagar: `${caminhoIgreja(gid)}/cadastros/${id}` }]);
    },

    // ------------------------------------------------ presença
    async marcarPresenca(gid, sid, dados) {
      await fs.gravar([{ atualizar: `${caminhoIgreja(gid)}/presenca/${sid}`, campos: { ...dados, ate: new Date(Date.now() + 5 * 60 * 1000) } }]);
    },

    async listarPresenca(gid) {
      return (await fs.listar(`${caminhoIgreja(gid)}/presenca`, { limite: 50 })).map((d) => ({ id: d.id, ...d.dados }));
    },

    async removerPresenca(gid, sid) {
      await fs.gravar([{ apagar: `${caminhoIgreja(gid)}/presenca/${sid}` }]);
    },
  };
}
