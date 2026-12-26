import { redirect } from "next/navigation";

// Shop registration lives in the Seller Center; old links keep working.
export default function SellerRegisterRedirect() {
  redirect(`${process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001"}/seller/dang-ky`);
}
