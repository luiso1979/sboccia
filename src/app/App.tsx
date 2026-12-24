import { useEffect } from "react";
import { flowerOf } from "../generator/garden.ts";
import { Collection } from "./Collection.tsx";
import { Guide } from "./Guide.tsx";
import { Play } from "./Play.tsx";
import { useRoute } from "./route.ts";
import { setIdle } from "./version.ts";

export function App() {
  const route = useRoute();
  const title =
    route.page === "play"
      ? `${flowerOf(route.id).name} · Sboccia`
      : route.page === "guide"
        ? "Come si gioca · Sboccia"
        : "Sboccia";
  useEffect(() => {
    document.title = title;
  }, [title]);
  useEffect(() => {
    setIdle(route.page === "collection");
  }, [route.page]);
  switch (route.page) {
    case "play":
      return <Play key={route.id} id={route.id} />;
    case "guide":
      return <Guide />;
    case "collection":
      return <Collection chapter={route.chapter} />;
  }
}
