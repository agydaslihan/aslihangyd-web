import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_portfoy_basvurulari_durum" AS ENUM('yeni', 'gorusuldu', 'yetki_bekleniyor', 'ilana_donustu', 'vazgecildi');
  CREATE TYPE "public"."enum_portfoy_basvurulari_islem_turu" AS ENUM('satilik', 'kiralik');
  CREATE TYPE "public"."enum_portfoy_basvurulari_portfoy_turu" AS ENUM('konut', 'isyeri', 'arsa', 'depo');
  CREATE TYPE "public"."enum_portfoy_basvurulari_oda_sayisi" AS ENUM('1+0', '1+1', '2+1', '3+1', '4+1', '5+1');
  CREATE TYPE "public"."enum_basvuru_gorselleri_durum" AS ENUM('karantina', 'kutuphaneye_alindi', 'reddedildi');
  CREATE TABLE "portfoy_basvurulari_notlar" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"tarih" timestamp(3) with time zone,
  	"metin" varchar NOT NULL
  );
  
  CREATE TABLE "portfoy_basvurulari" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"durum" "enum_portfoy_basvurulari_durum" DEFAULT 'yeni' NOT NULL,
  	"olusan_ilan_id" integer,
  	"ozet" varchar,
  	"islem_turu" "enum_portfoy_basvurulari_islem_turu" NOT NULL,
  	"portfoy_turu" "enum_portfoy_basvurulari_portfoy_turu",
  	"mahalle_id" integer,
  	"mahalle_disi" varchar,
  	"baslik" varchar,
  	"fiyat_beklentisi" numeric,
  	"brut_m2" numeric,
  	"net_m2" numeric,
  	"oda_sayisi" "enum_portfoy_basvurulari_oda_sayisi",
  	"bulundugu_kat" varchar,
  	"bina_yasi" numeric,
  	"aciklama" varchar,
  	"ad_soyad" varchar NOT NULL,
  	"telefon" varchar,
  	"eposta" varchar,
  	"acik_adres" varchar,
  	"kvkk_onay" boolean DEFAULT false NOT NULL,
  	"kvkk_onay_tarihi" timestamp(3) with time zone,
  	"saklama_bitis" timestamp(3) with time zone,
  	"pazarlama_onayi" boolean DEFAULT false,
  	"gonderildigi_sayfa" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "basvuru_gorselleri" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"basvuru_id" integer NOT NULL,
  	"durum" "enum_basvuru_gorselleri_durum" DEFAULT 'karantina' NOT NULL,
  	"kutuphane_gorseli_id" integer,
  	"gonderilen_ad" varchar,
  	"islem_notu" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric
  );
  
  ALTER TABLE "ilanlar" ADD COLUMN "kaynak_basvuru_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "portfoy_basvurulari_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "basvuru_gorselleri_id" integer;
  ALTER TABLE "kurumsal_bilgiler" ADD COLUMN "basvuru_yanit_suresi" varchar;
  ALTER TABLE "site_bolumleri" ADD COLUMN "portfoye_ekle" boolean DEFAULT true;
  ALTER TABLE "portfoy_basvurulari_notlar" ADD CONSTRAINT "portfoy_basvurulari_notlar_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."portfoy_basvurulari"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "portfoy_basvurulari" ADD CONSTRAINT "portfoy_basvurulari_olusan_ilan_id_ilanlar_id_fk" FOREIGN KEY ("olusan_ilan_id") REFERENCES "public"."ilanlar"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "portfoy_basvurulari" ADD CONSTRAINT "portfoy_basvurulari_mahalle_id_mahalleler_id_fk" FOREIGN KEY ("mahalle_id") REFERENCES "public"."mahalleler"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "basvuru_gorselleri" ADD CONSTRAINT "basvuru_gorselleri_basvuru_id_portfoy_basvurulari_id_fk" FOREIGN KEY ("basvuru_id") REFERENCES "public"."portfoy_basvurulari"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "basvuru_gorselleri" ADD CONSTRAINT "basvuru_gorselleri_kutuphane_gorseli_id_medya_id_fk" FOREIGN KEY ("kutuphane_gorseli_id") REFERENCES "public"."medya"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "portfoy_basvurulari_notlar_order_idx" ON "portfoy_basvurulari_notlar" USING btree ("_order");
  CREATE INDEX "portfoy_basvurulari_notlar_parent_id_idx" ON "portfoy_basvurulari_notlar" USING btree ("_parent_id");
  CREATE INDEX "portfoy_basvurulari_durum_idx" ON "portfoy_basvurulari" USING btree ("durum");
  CREATE INDEX "portfoy_basvurulari_olusan_ilan_idx" ON "portfoy_basvurulari" USING btree ("olusan_ilan_id");
  CREATE INDEX "portfoy_basvurulari_islem_turu_idx" ON "portfoy_basvurulari" USING btree ("islem_turu");
  CREATE INDEX "portfoy_basvurulari_mahalle_idx" ON "portfoy_basvurulari" USING btree ("mahalle_id");
  CREATE INDEX "portfoy_basvurulari_saklama_bitis_idx" ON "portfoy_basvurulari" USING btree ("saklama_bitis");
  CREATE INDEX "portfoy_basvurulari_updated_at_idx" ON "portfoy_basvurulari" USING btree ("updated_at");
  CREATE INDEX "portfoy_basvurulari_created_at_idx" ON "portfoy_basvurulari" USING btree ("created_at");
  CREATE INDEX "basvuru_gorselleri_basvuru_idx" ON "basvuru_gorselleri" USING btree ("basvuru_id");
  CREATE INDEX "basvuru_gorselleri_durum_idx" ON "basvuru_gorselleri" USING btree ("durum");
  CREATE INDEX "basvuru_gorselleri_kutuphane_gorseli_idx" ON "basvuru_gorselleri" USING btree ("kutuphane_gorseli_id");
  CREATE INDEX "basvuru_gorselleri_updated_at_idx" ON "basvuru_gorselleri" USING btree ("updated_at");
  CREATE INDEX "basvuru_gorselleri_created_at_idx" ON "basvuru_gorselleri" USING btree ("created_at");
  CREATE UNIQUE INDEX "basvuru_gorselleri_filename_idx" ON "basvuru_gorselleri" USING btree ("filename");
  ALTER TABLE "ilanlar" ADD CONSTRAINT "ilanlar_kaynak_basvuru_id_portfoy_basvurulari_id_fk" FOREIGN KEY ("kaynak_basvuru_id") REFERENCES "public"."portfoy_basvurulari"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_portfoy_basvurulari_fk" FOREIGN KEY ("portfoy_basvurulari_id") REFERENCES "public"."portfoy_basvurulari"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_basvuru_gorselleri_fk" FOREIGN KEY ("basvuru_gorselleri_id") REFERENCES "public"."basvuru_gorselleri"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "ilanlar_kaynak_basvuru_idx" ON "ilanlar" USING btree ("kaynak_basvuru_id");
  CREATE INDEX "payload_locked_documents_rels_portfoy_basvurulari_id_idx" ON "payload_locked_documents_rels" USING btree ("portfoy_basvurulari_id");
  CREATE INDEX "payload_locked_documents_rels_basvuru_gorselleri_id_idx" ON "payload_locked_documents_rels" USING btree ("basvuru_gorselleri_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "portfoy_basvurulari_notlar" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "portfoy_basvurulari" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "basvuru_gorselleri" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "portfoy_basvurulari_notlar" CASCADE;
  DROP TABLE "portfoy_basvurulari" CASCADE;
  DROP TABLE "basvuru_gorselleri" CASCADE;
  ALTER TABLE "ilanlar" DROP CONSTRAINT "ilanlar_kaynak_basvuru_id_portfoy_basvurulari_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_portfoy_basvurulari_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_basvuru_gorselleri_fk";
  
  DROP INDEX "ilanlar_kaynak_basvuru_idx";
  DROP INDEX "payload_locked_documents_rels_portfoy_basvurulari_id_idx";
  DROP INDEX "payload_locked_documents_rels_basvuru_gorselleri_id_idx";
  ALTER TABLE "ilanlar" DROP COLUMN "kaynak_basvuru_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "portfoy_basvurulari_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "basvuru_gorselleri_id";
  ALTER TABLE "kurumsal_bilgiler" DROP COLUMN "basvuru_yanit_suresi";
  ALTER TABLE "site_bolumleri" DROP COLUMN "portfoye_ekle";
  DROP TYPE "public"."enum_portfoy_basvurulari_durum";
  DROP TYPE "public"."enum_portfoy_basvurulari_islem_turu";
  DROP TYPE "public"."enum_portfoy_basvurulari_portfoy_turu";
  DROP TYPE "public"."enum_portfoy_basvurulari_oda_sayisi";
  DROP TYPE "public"."enum_basvuru_gorselleri_durum";`)
}
