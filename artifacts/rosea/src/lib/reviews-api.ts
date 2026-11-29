export type ReviewStatus = "pending" | "approved" | "rejected";

export type PublicReview = {
  id: string;
  rating: number;
  comment: string;
  name: string | null;
  createdAt: string;
};

export type AdminReview = PublicReview & {
  orderReference: string | null;
  status: ReviewStatus;
};

export type PublicReviewsResponse = {
  averageRating: number;
  totalApproved: number;
  reviews: PublicReview[];
};

async function jsonRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = typeof data.error === "string" ? data.error : "request_failed";
    throw new Error(code);
  }
  return data as T;
}

export function getPublicReviews() {
  return jsonRequest<PublicReviewsResponse>("/api/reviews");
}

export function submitCustomerReview(input: {
  rating: number;
  comment: string;
  name: string;
  orderReference: string;
  website: string;
}) {
  return jsonRequest<{ status: "pending" }>("/api/reviews", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getAdminReviews(status: ReviewStatus) {
  return jsonRequest<{ reviews: AdminReview[] }>(
    `/api/admin/reviews?status=${encodeURIComponent(status)}`,
  );
}

export function moderateReview(id: string, action: "approve" | "reject") {
  return jsonRequest<{ status: ReviewStatus }>(`/api/admin/reviews/${id}/${action}`, {
    method: "POST",
  });
}

export function deletePublishedReview(id: string) {
  return jsonRequest<{ status: "deleted" }>(`/api/admin/reviews/${id}`, {
    method: "DELETE",
  });
}
