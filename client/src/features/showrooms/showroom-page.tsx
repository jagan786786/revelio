"use client";

import { ShowroomView } from "./components/showroom-view";
import { useShowroomPage } from "./hooks/use-showroom-page";

export function ShowroomPage({ showroomId }: { showroomId: string }) {
  return <ShowroomView state={useShowroomPage(showroomId)} />;
}
