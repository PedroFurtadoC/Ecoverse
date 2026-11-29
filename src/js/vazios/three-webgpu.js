// Fica no lugar de 'three/webgpu' no pacote. As bibliotecas do globo importam
// o renderizador WebGPU inteiro (mais de 600 kB) para dois usos que o Ecoverse
// não tem: desenhar com WebGPU e calcular mapas de calor na placa de vídeo.
// Se um dia algum for ligado, tire o atalho do vite.config.js.

function foraDoPacote(nome) {
  throw new Error(`${nome} não entra no pacote do Ecoverse (ver src/js/vazios)`);
}

export class WebGPURenderer {
  constructor() { foraDoPacote('WebGPURenderer'); }
}

export class StorageInstancedBufferAttribute {
  constructor() { foraDoPacote('StorageInstancedBufferAttribute'); }
}
