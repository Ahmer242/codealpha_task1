"use client";

import { useQuery } from "@tanstack/react-query";
import type { OwnProfileDto } from "@circle/shared";
import { apiRequest } from "@/lib/api-client";

export function useMeQuery() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => apiRequest<OwnProfileDto | null>("/me"),
  });
}
