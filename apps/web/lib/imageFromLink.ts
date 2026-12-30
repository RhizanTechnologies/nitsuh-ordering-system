import { fetchApi } from './api';

/** Gets the photo behind a pasted link, ready to be handled like an uploaded file. */
export async function imageFromLink(link: string): Promise<File> {
  const text = link.trim();
  const dataUrl = /^data:image\//i.test(text)
    ? text
    : (await fetchApi('/menu/image-from-link', { method: 'POST', body: JSON.stringify({ link: text }) })).dataUrl;
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], 'photo', { type: blob.type });
}
