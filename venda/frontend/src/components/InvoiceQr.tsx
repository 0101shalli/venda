import { useEffect, useState } from "react";

/** The invoice number as a QR code, as on the printed receipt. */
export default function InvoiceQr({ number }: { number: string }) {
  const [image, setImage] = useState("");

  useEffect(() => {
    let current = true;
    setImage("");
    if (number) {
      fetch(`/api/invoice-qr?number=${encodeURIComponent(number)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => current && setImage(data?.image || ""))
        .catch(() => {});
    }
    return () => {
      current = false;
    };
  }, [number]);

  return image ? <img src={image} alt={`QR ${number}`} className="mx-auto my-2 h-24 w-24 rounded bg-white" /> : null;
}
