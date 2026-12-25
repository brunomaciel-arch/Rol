// Temas de cor do programa. As cores ficam em src/index.css ([data-tema=…]); aqui, só os nomes
// aceitos e o fundo da janela, para ela já abrir na cor certa.
export const TEMAS = { padrao: '#121212', verde: '#0e2217', azul: '#00223f' };

/** Nome de tema válido; qualquer outra coisa vira o padrão. */
export const temaValido = (t) => (typeof t === 'string' && Object.hasOwn(TEMAS, t) ? t : 'padrao');
