"use client";

import { useParams } from "next/navigation";
import { FollowListView } from "@/features/follows/follow-list-view";

export default function FollowersPage() {
  const params = useParams<{ username: string }>();
  return <FollowListView username={params.username} kind="followers" />;
}
