export const TRACKS = [
  { id: 'orbita_rosa', name: 'Órbita Rosa', caption: 'Drift entre as estrelas', tag: 'ESPACIAL', color: '#f536b9', sky: 0x090b21, fog: 0x151032, sun: 0xbcb7ff, ground: 0x111128, intensity: 2.0, ambient: .65, night: true, difficulty: 'FLUIDA', description: 'Asfalto rosa, néon ciano e o universo como cenário.' },
  { id: 'serra_de_barro', name: 'Serra de Barro', caption: 'Até o topo, de lado', tag: 'MONTANHA', color: '#f8ac64', sky: 0x91a5ba, fog: 0xa6b3bb, sun: 0xffdb9b, ground: 0x75685a, intensity: 2.5, ambient: 1.0, night: false, difficulty: 'TÉCNICA', description: 'Ganhe altitude em curvas fechadas, sob a luz do fim de tarde.' },
  { id: 'costa_pastel', name: 'Costa Pastel', caption: 'Sol, mar e contraesterço', tag: 'LITORAL', color: '#78e2ce', sky: 0x86c9da, fog: 0xaed6df, sun: 0xffe6c3, ground: 0x57969a, intensity: 2.4, ambient: 1.1, night: false, difficulty: 'FLUIDA', description: 'Pontes sobre água turquesa e curvas na brisa do litoral.' },
  { id: 'caldeira_neon', name: 'Caldeira Neon', caption: 'Não perca a linha', tag: 'VULCÃO', color: '#ff8159', sky: 0x160e22, fog: 0x28182c, sun: 0xd4b3ef, ground: 0x4b1828, intensity: 1.8, ambient: .6, night: true, difficulty: 'INTENSA', description: 'Lava acesa, cristais e grampos para testar o seu controle.' },
];
export const asset = (path) => `${import.meta.env.BASE_URL}assets/${path}`;
