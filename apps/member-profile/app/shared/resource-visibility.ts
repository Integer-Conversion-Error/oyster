export const hiddenRecording = 'https://www.youtube.com/watch?v=mz2xcQ6KjF0';

export function isVisibleResource(resource: { link: string | null }) {
  return resource.link !== hiddenRecording;
}
