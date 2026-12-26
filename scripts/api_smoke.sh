#!/usr/bin/env bash
# Regression checks for auth, RBAC and validation. Creates no rows that it does not delete.
# Usage: ADMIN_PASSWORD=... scripts/api_smoke.sh [base-url]
set -uo pipefail
BASE="${1:-http://localhost:8080/api/v1}"
ADMIN_EMAIL="${ADMIN_EMAIL:-anhkhoa@gmail.com}"
JAR_ADMIN="$(mktemp)"; JAR_CUST="$(mktemp)"
trap 'rm -f "$JAR_ADMIN" "$JAR_CUST" /tmp/smoke.json' EXIT
FAIL=0
J=(-H "Content-Type: application/json")

check() { # expected-code label curl-args...
  local want="$1" label="$2"; shift 2
  local got
  got=$(curl -s -o /tmp/smoke.json -w '%{http_code}' "$@")
  if [ "$got" = "$want" ]; then echo "ok   $label"; else echo "FAIL $label: want $want got $got $(head -c 160 /tmp/smoke.json)"; FAIL=1; fi
}

curl -s -c "$JAR_ADMIN" "${J[@]}" -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" "$BASE/admin/auth/login" -o /dev/null
curl -s -c "$JAR_CUST" "${J[@]}" -d '{"email":"lananh.nguyen88@gmail.com","password":"KhachHang2026@"}' "$BASE/auth/login" -o /dev/null

check 401 "login wrong password" "${J[@]}" -d '{"email":"lananh.nguyen88@gmail.com","password":"wrong"}' "$BASE/auth/login"
check 401 "admin api anonymous" "$BASE/admin/orders"
check 403 "admin api as customer" -b "$JAR_CUST" "$BASE/admin/orders"
check 200 "admin overview" -b "$JAR_ADMIN" "$BASE/admin/overview?days=7"
check 200 "public products" "$BASE/products?limit=5"
check 404 "unknown product" "$BASE/products/00000000-0000-0000-0000-000000000000"
check 400 "bad product id" "$BASE/products/not-a-uuid"

check 400 "register bad email" "${J[@]}" -d '{"email":"bad","password":"ValidPass2026@","full_name":"An Binh"}' "$BASE/auth/register"
check 400 "register long name" "${J[@]}" -d "{\"email\":\"x1@gmail.com\",\"password\":\"ValidPass2026@\",\"full_name\":\"$(printf 'A%.0s' {1..300})\"}" "$BASE/auth/register"
check 400 "register bad phone" "${J[@]}" -d '{"email":"x1@gmail.com","password":"ValidPass2026@","full_name":"An Binh","phone":"abc"}' "$BASE/auth/register"
check 409 "register duplicate" "${J[@]}" -d '{"email":"lananh.nguyen88@gmail.com","password":"ValidPass2026@","full_name":"An Binh"}' "$BASE/auth/register"

PID=$(curl -s "$BASE/products?limit=1" | python3 -c 'import json,sys;print(json.load(sys.stdin)["products"][0]["id"])')
order() { printf '{"customerName":"%s","phone":"%s","address":"12 Lê Lợi, Q.1, TP.HCM","paymentMethod":"%s","items":%s}' "$1" "$2" "$3" "$4"; }
check 401 "order without sign-in" "${J[@]}" -d "{}" "$BASE/orders"
check 400 "order bad phone" -b "$JAR_CUST" "${J[@]}" -d "$(order 'Nguyễn Văn A' abc COD "[{\"product_id\":\"$PID\",\"quantity\":1}]")" "$BASE/orders"
check 400 "order bad payment" -b "$JAR_CUST" "${J[@]}" -d "$(order 'Nguyễn Văn A' 0901234567 BITCOIN "[{\"product_id\":\"$PID\",\"quantity\":1}]")" "$BASE/orders"
check 400 "order zero quantity" -b "$JAR_CUST" "${J[@]}" -d "$(order 'Nguyễn Văn A' 0901234567 COD "[{\"product_id\":\"$PID\",\"quantity\":0}]")" "$BASE/orders"
check 400 "order unknown item" -b "$JAR_CUST" "${J[@]}" -d "$(order 'Nguyễn Văn A' 0901234567 COD '[{"name":"ghost","quantity":1}]')" "$BASE/orders"
check 409 "order over stock" -b "$JAR_CUST" "${J[@]}" -d "$(order 'Nguyễn Văn A' 0901234567 COD "[{\"product_id\":\"$PID\",\"quantity\":999}]")" "$BASE/orders"

BR=b0000000-0000-0000-0000-000000000003; CT=c0000000-0000-0000-0000-000000000001
prod() { printf '{"oem_number":"ZZ-SMOKE","sku":"%s","name":"Sản phẩm kiểm thử","brand_id":"%s","category_id":"%s","retail_price":%s,"wholesale_price":%s,"stock_quantity":5}' "$1" "$BR" "$CT" "$2" "$3"; }
check 400 "product negative price" -b "$JAR_ADMIN" "${J[@]}" -d "$(prod ZZ-SMOKE -1 0)" "$BASE/admin/products"
check 400 "product wholesale above retail" -b "$JAR_ADMIN" "${J[@]}" -d "$(prod ZZ-SMOKE 1000 2000)" "$BASE/admin/products"
check 201 "product create" -b "$JAR_ADMIN" "${J[@]}" -d "$(prod ZZ-SMOKE 100000 80000)" "$BASE/admin/products"
SMOKE_ID=$(python3 -c 'import json;print(json.load(open("/tmp/smoke.json"))["product"]["id"])' 2>/dev/null || true)
check 409 "product duplicate sku" -b "$JAR_ADMIN" "${J[@]}" -d "$(prod ZZ-SMOKE 100000 80000)" "$BASE/admin/products"
check 200 "product delete" -b "$JAR_ADMIN" -X DELETE "$BASE/admin/products/$SMOKE_ID"
check 404 "product delete again" -b "$JAR_ADMIN" -X DELETE "$BASE/admin/products/$SMOKE_ID"

check 400 "coupon percent above 100" -b "$JAR_ADMIN" "${J[@]}" -d '{"code":"ZZSMOKE","discount_type":"PERCENT","discount_value":150}' "$BASE/admin/coupons"
check 400 "coupon bad code" -b "$JAR_ADMIN" "${J[@]}" -d '{"code":"a b","discount_type":"FIXED","discount_value":1000}' "$BASE/admin/coupons"
check 400 "quote json body" "${J[@]}" -d '{}' "$BASE/quotes"
check 400 "quote bad phone" -F garage_name=Gara -F phone=abc -F part_list="má phanh" "$BASE/quotes"
check 400 "comment too long" -b "$JAR_CUST" "${J[@]}" -d "{\"content\":\"$(printf 'x%.0s' {1..1600})\"}" "$BASE/posts/bugi-iridium-co-dang-tien-khong/comments"

exit $FAIL
