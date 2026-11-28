// Fica no lugar de 'h3-js' no pacote. A grade de hexágonos (perto de 200 kB,
// com um módulo compilado que reserva memória ao carregar) só serve às
// camadas de hexágonos do three-globe, que o Ecoverse não usa.

function foraDoPacote() {
  throw new Error('h3-js não entra no pacote do Ecoverse (ver src/js/vazios)');
}

export const latLngToCell = foraDoPacote;
export const cellToLatLng = foraDoPacote;
export const cellToBoundary = foraDoPacote;
export const polygonToCells = foraDoPacote;
