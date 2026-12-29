import "./caption.css";
import {chapters,frameAt} from "./timeline";

// A player can select this renderer when WebGL is unavailable or rendering is too slow.
// It has the same synchronous time and size controls as the live scene.
export function createStillScene(host:HTMLElement) {
  const image=document.createElement("img");
  image.className="penguins-film-still";
  const caption=document.createElement("p");
  caption.className="penguins-film-caption";
  host.append(image,caption);
  let portrait=false,seconds=0;
  function seek(t:number) {
    seconds=t;
    const chapter=chapters[frameAt(t).chapter];
    const src=portrait?chapter.portrait:chapter.still;
    if(image.getAttribute("src")!==src) image.src=src;
    image.alt=chapter.alt;
    caption.textContent=chapter.caption;
  }
  function resize(w:number,h:number) {
    portrait=w/Math.max(1,h)<.84;
    seek(seconds);
  }
  resize(host.clientWidth,host.clientHeight);
  return {seek,resize,dispose(){image.remove();caption.remove();}};
}
