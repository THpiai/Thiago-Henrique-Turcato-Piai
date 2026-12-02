/** Foto reduzida (até 1600 px, JPEG): economiza dados e espaço no celular. */
export async function reduzirFoto(arq: File): Promise<Blob> {
  try {
    const img = await createImageBitmap(arq)
    const k = Math.min(1, 1600 / Math.max(img.width, img.height))
    const tela = document.createElement('canvas')
    tela.width = Math.round(img.width * k); tela.height = Math.round(img.height * k)
    tela.getContext('2d')!.drawImage(img, 0, 0, tela.width, tela.height)
    return await new Promise((ok) => tela.toBlob((b) => ok(b ?? arq), 'image/jpeg', 0.8))
  } catch {
    return arq
  }
}
