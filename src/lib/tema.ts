// Tema de cores: preferência deste computador, guardada com as opções do programa
// (preferencias.json), nunca nos dados da igreja. Atas, ofícios e certidões não mudam de cor.
import { useState } from 'react';

export type Tema = 'padrao' | 'verde' | 'azul';

export const TEMAS: { id: Tema; nome: string; descricao: string }[] = [
  { id: 'padrao', nome: 'Grafite e ouro', descricao: 'O visual original do Rol.' },
  { id: 'verde', nome: 'Verde presbiteriano', descricao: 'O verde da Igreja Presbiteriana do Brasil, com dourado.' },
  { id: 'azul', nome: 'Azul da Escócia', descricao: 'O azul da Igreja da Escócia, com o branco da cruz de Santo André.' },
];

const aplicar = (t: Tema) => document.documentElement.setAttribute('data-tema', t);

/** Aplica o tema guardado antes de a tela ser desenhada. */
export const iniciarTema = () => aplicar((window.secretaria?.tema?.() as Tema) ?? 'padrao');

export function useTema(): [Tema, (t: Tema) => void] {
  const [tema, setTema] = useState<Tema>(() => (document.documentElement.getAttribute('data-tema') as Tema) ?? 'padrao');
  return [
    tema,
    (t) => {
      setTema(t);
      aplicar(t);
      window.secretaria?.definirTema?.(t);
    },
  ];
}
