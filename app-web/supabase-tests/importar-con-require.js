// Transformador de Jest solo para PGlite: cambia `import("fs")` por
// `module.require("fs")` (el require de siempre), porque Jest no permite import() dinámico sin opciones extra.

const IMPORT_DINAMICO = /\bimport\((["'][^"']+["'])\)/g;

module.exports = {
  process(codigo) {
    return { code: codigo.replace(IMPORT_DINAMICO, 'Promise.resolve(module.require($1))') };
  },
};
