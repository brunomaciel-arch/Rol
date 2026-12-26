// Estado da nuvem (conta e sincronização da igreja aberta), atualizado pelo processo principal.
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

export interface ContaNuvem {
  uid: string;
  email: string;
  nome: string | null;
  verificado: boolean;
  provedor: 'senha' | 'google';
}

export interface Presenca {
  nome: string;
  dispositivo: string;
  area: string;
  eu: boolean;
}

export interface VersaoRemota {
  versao: number;
  por: string | null;
  em: string | null;
}

export interface EstadoNuvem {
  configurada: boolean;
  google: boolean;
  conta: ContaNuvem | null;
  sessaoGuardada: boolean;
  igreja: null | {
    id: string;
    vinculada: boolean;
    gid: string | null;
    outraConta: boolean;
    removida: boolean;
    papel: 'dono' | 'editor' | null;
    versao: number | null;
    pendente: boolean;
    enviando: boolean;
    ultimoEnvio: string | null;
    proximoEnvio: number | null;
    ultimaVerificacao: string | null;
    offline: boolean;
    erro: string | null;
    conflito: VersaoRemota | null;
    remotoNovo: VersaoRemota | null;
    presenca: Presenca[];
    formulario: { aberto: boolean; link: string | null } | null;
    recebidos: number;
    anexos: null | { ligados: boolean; enviando: boolean; erro: string | null; ocupado: number; limite: number; semEspaco: number };
  };
}

/** Nomes amigáveis das áreas da tela (para "Fulano também está em …"). */
export const AREAS_TELA: Record<string, string> = {
  painel: 'Painel',
  rol: 'Rol de membros',
  membros: 'Ficha de membro',
  comunicacao: 'Lista para comunicação',
  cadastros: 'Cadastros recebidos',
  movimentacoes: 'Movimentações',
  governo: 'Oficiais e governo',
  atas: 'Atas do Conselho',
  documentos: 'Cartas e certidões',
  oficios: 'Ofícios e documentos',
  'relatorio-anual': 'Relatório ao Presbitério',
  funcoes: 'Funções da igreja',
  pastoral: 'Área pastoral',
  ebd: 'Escola Dominical',
  atividades: 'Atividades',
  estatisticas: 'Estatísticas',
  tesouraria: 'Tesouraria',
  aniversarios: 'Aniversários e bodas',
  assembleias: 'Assembleias',
  configuracoes: 'Configurações',
};

export function useNuvem() {
  const [estado, setEstado] = useState<EstadoNuvem | null>(null);
  const atualizar = useCallback(() => api.get<EstadoNuvem>('/nuvem/estado').then(setEstado).catch(() => {}), []);
  useEffect(() => {
    atualizar();
    const parar = window.secretaria?.onNuvem?.((e) => setEstado(e as EstadoNuvem));
    return () => parar?.();
  }, [atualizar]);
  return { estado, atualizar, setEstado };
}
