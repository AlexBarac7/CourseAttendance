"use client";

import { use } from "react";
import { Projection } from "../../../attendance/projection";

export default function ProjectionPage({ params }: PageProps<"/prezenta/[id]/proiectie">) {
  return <Projection id={use(params).id} />;
}
