// Configuração da nuvem (Firebase), de dois arquivos:
//   config/nuvem.json    dados do projeto, no repositório;
//   config/chaves.json   chave de API e chave do cliente Google, FORA do repositório: criado por
//                        `npm run chaves` ou, na versão publicada, pelos Secrets do GitHub.
// As chaves vão dentro do programa instalado e por isso não são segredos fortes; quem protege os
// dados são as regras do Firestore e a cifragem feita aqui no computador.
//
// Testes e desenvolvimento: ROL_NUVEM_CONFIG aponta outro arquivo; ROL_EMULADOR_AUTH e
// ROL_EMULADOR_FIRESTORE (host:porta) usam os emuladores locais do Firebase.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

let atual = null;

function lerJson(arquivo) {
  try {
    return JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch {
    return {};
  }
}

/** Conteúdo dos arquivos de configuração, já juntos. */
export function lerArquivos(pasta = path.join(RAIZ, 'config')) {
  if (process.env.ROL_NUVEM_CONFIG) return lerJson(process.env.ROL_NUVEM_CONFIG);
  return { ...lerJson(path.join(pasta, 'nuvem.json')), ...lerJson(path.join(pasta, 'chaves.json')) };
}

export function lerConfig() {
  if (atual) return atual;
  const bruto = lerArquivos();
  const projectId = String(bruto.projectId || '').trim();
  const emuAuth = process.env.ROL_EMULADOR_AUTH;
  const emuFs = process.env.ROL_EMULADOR_FIRESTORE;
  atual = {
    ativo: bruto.ativo !== false && !!projectId && !!bruto.apiKey,
    projectId,
    apiKey: String(bruto.apiKey || '').trim(),
    googleClientId: String(bruto.googleClientId || '').trim(),
    googleClientSecret: String(bruto.googleClientSecret || '').trim(),
    // Espaço de anexos por igreja na nuvem. O teto que vale é o das regras (firestore.rules).
    anexosBytes: Math.max(0, Number(bruto.anexosMB ?? 40)) * 1_000_000,
    formularioUrl: String(bruto.formularioUrl || '').trim() || (projectId ? `https://${projectId}.web.app/cadastro/` : ''),
    urls: {
      auth: emuAuth ? `http://${emuAuth}/identitytoolkit.googleapis.com/v1` : 'https://identitytoolkit.googleapis.com/v1',
      token: emuAuth ? `http://${emuAuth}/securetoken.googleapis.com/v1` : 'https://securetoken.googleapis.com/v1',
      firestore: `${emuFs ? `http://${emuFs}` : 'https://firestore.googleapis.com'}/v1/projects/${projectId}/databases/(default)/documents`,
    },
    emulador: !!(emuAuth || emuFs),
  };
  return atual;
}

/** Só para testes: força outra configuração. */
export function definirConfig(c) {
  atual = c;
}

export const nuvemConfigurada = () => lerConfig().ativo;
