"use client";

import { useEffect } from "react";
import { rememberCampaign } from "./campaign";

export default function CampaignMemory() {
  useEffect(rememberCampaign, []);
  return null;
}
