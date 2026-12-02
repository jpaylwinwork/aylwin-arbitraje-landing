import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEntrada, getEntradas, formatearFecha, estaPublicada } from "@/lib/boletin-miguel";
import { JsonLd, articleSchema } from "@/lib/schema";
import MiguelCierreCta from "@/components/miguel/MiguelCierreCta";
import MiguelCtaContextual from "@/components/miguel/MiguelCtaContextual";
import MiguelRelacionados, { type EnlaceRelacionado } from "@/components/miguel/MiguelRelacionados";
import { getSatelite } from "@/lib/satelites-miguel";
import { SITIO_MIGUEL } from "@/lib/hosts-miguel";

const MIGUEL_AUTHOR = {
  "@type": "Person" as const,
  name: "Miguel Aylwin Fernández",
  url: `${SITIO_MIGUEL}/quien-soy`,
};

export function generateStaticParams() {
  return getEntradas().map((e) => ({ slug: e.slug }));
}

// Solo existen las rutas que generateStaticParams devuelve. Sin esto, una
// entrada aún no publicada se intentaría renderizar a demanda si alguien
// acierta la URL, y el markdown que necesita leer no está garantizado dentro
// del bundle serverless. Con dynamicParams en false devuelve 404 y listo.
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const e = getEntrada(slug);
  if (!e) return {};
  // <title> y meta description cortos para Google; el titular largo se
  // queda en el H1 y al compartir en redes, donde sí se ve completo y funciona
  // como gancho (manual de optimización, §1.1).
  const descripcion = e.seoDescription ?? e.description;
  return {
    alternates: { canonical: `/boletin/${slug}` },
    title: e.seoTitle ?? e.title,
    description: descripcion,
    openGraph: {
      type: "article",
      title: e.title,
      description: descripcion,
      publishedTime: e.date || undefined,
      // Si la entrada trae foto propia, esa es la que se ve al compartirla;
      // si no, hereda el retrato definido en el layout.
      ...(e.imagen ? { images: [{ url: e.imagen }] } : {}),
    },
  };
}

export default async function EntradaBoletinPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const entrada = getEntrada(slug);
  if (!entrada || !estaPublicada(entrada)) notFound();

  // El satélite explica el tema de fondo; esta nota trae el fallo. Se enlaza
  // el pilar primero y después los satélites, de lo general a lo concreto.
  const relacionados: EnlaceRelacionado[] = [
    ...entrada.pilares.map((p) => ({
      href: p === "construccion" ? "/arbitraje-construccion-chile" : "/arbitraje-inmobiliario-chile",
      label:
        p === "construccion"
          ? "Arbitraje en contratos de construcción"
          : "Arbitraje en conflictos inmobiliarios",
    })),
    ...entrada.relacionados
      .map((slug) => {
        const sat = getSatelite(slug);
        return sat ? { href: `/${slug}`, label: sat.title } : null;
      })
      .filter((e): e is EnlaceRelacionado => e !== null),
  ];

  // Otras sentencias del Monitor sobre lo mismo. `relacionados` admite
  // también entradas, y el enlace se hace recíproco solo: si una entrada
  // nueva cita a una antigua, la antigua la muestra sin tener que editarla.
  // Solo entradas ya publicadas —una programada para mañana no se enlaza—, y
  // como mucho cinco, para que el bloque siga siendo una sugerencia y no un
  // segundo índice.
  const publicadas = getEntradas();
  const citadas = entrada.relacionados.filter((s) => publicadas.some((e) => e.slug === s));
  const queMeCitan = publicadas.filter((e) => e.relacionados.includes(entrada.slug)).map((e) => e.slug);
  const jurisprudencia: EnlaceRelacionado[] = [...new Set([...citadas, ...queMeCitan])]
    .filter((s) => s !== entrada.slug)
    .slice(0, 5)
    .map((s) => {
      const e = publicadas.find((x) => x.slug === s)!;
      return { href: `/boletin/${s}`, label: e.title };
    });

  const schema = articleSchema({
    headline: entrada.title,
    description: entrada.description,
    datePublished: entrada.date,
    slug: `boletin/${entrada.slug}`,
    baseUrl: SITIO_MIGUEL,
    author: MIGUEL_AUTHOR,
  });

  return (
    <>
    <div className="miguel-container miguel-body" style={{ paddingTop: "3rem", paddingBottom: "3rem" }}>
      <JsonLd data={schema} />

      <div className="miguel-page-title">
        <p className="miguel-label">
          Monitor Jurisprudencial · {entrada.categoria}
          {entrada.date ? ` · ${formatearFecha(entrada.date)}` : ""}
        </p>
        <h1 className="miguel-display-title">{entrada.title}</h1>
      </div>

      {entrada.imagen ? (
        <figure className="miguel-boletin-figura">
          <Image
            src={entrada.imagen}
            alt={entrada.imagenAlt ?? ""}
            width={1600}
            height={1068}
            priority
            sizes="(max-width: 760px) 100vw, 720px"
          />
          {entrada.imagenCredito ? <figcaption>{entrada.imagenCredito}</figcaption> : null}
        </figure>
      ) : null}

      <div dangerouslySetInnerHTML={{ __html: entrada.html }} />

      <p className="miguel-boletin-fuente">
        <strong>Fuente:</strong>{" "}
        {entrada.fuenteUrl ? (
          <a href={entrada.fuenteUrl} target="_blank" rel="noopener noreferrer">
            {entrada.fuente}
          </a>
        ) : (
          entrada.fuente
        )}
      </p>

      <MiguelRelacionados titulo="Sobre este tema" enlaces={relacionados} />
      <MiguelRelacionados titulo="Jurisprudencia relacionada" enlaces={jurisprudencia} />

      <p style={{ marginTop: "2.5rem" }}>
        <Link href="/boletin">← Volver al Monitor Jurisprudencial</Link>
      </p>
    </div>
      {entrada.ctaTipo ? (
        <MiguelCtaContextual
          tipo={entrada.ctaTipo}
          slug={entrada.slug}
          tituloNota={entrada.seoTitle ?? entrada.title}
          mensajeWhatsapp={entrada.whatsappMensaje}
        />
      ) : (
        <MiguelCierreCta />
      )}
    </>
  );
}
