"""python3 -m unittest test_pases (desde .github/x)"""
import unittest
from datetime import datetime, timedelta, timezone

import pases

AHORA = datetime(2026, 12, 28, 15, tzinfo=timezone.utc)


def pase(**k):
    base = {"id": "zalazar", "jugador": "Maximiliano Zalazar", "origen": {"id": "boca-juniors", "nombre": "Boca"},
            "destino": {"id": "atletico-tucuman", "nombre": "Atlético Tucumán"}, "estado": "AVANZADO",
            "periodista": "@CLMerlo", "link": "https://x.com/CLMerlo/status/1", "prensa": True,
            "at": (AHORA - timedelta(hours=1)).isoformat()}
    return {**base, **k}


def elegidos(lista, hechos=(), **k):
    return [p["id"] for p in pases.elegir(lista, AHORA, hechos=set(hechos).__contains__, **k)]


class Pases(unittest.TestCase):
    def test_cita_y_no_afirma_lo_que_falta(self):
        texto, _ = pases.armar(pase())
        self.assertIn("Lo contó @CLMerlo.", texto)
        self.assertIn("Todavía falta la firma", texto)
        self.assertIn("rumor", pases.armar(pase(estado="RUMOR"))[0])

    def test_sin_datos_no_sale(self):
        malos = [pase(jugador="Zalazar"), pase(periodista=None), pase(estado="OTRO"),
                 pase(at=None), pase(destino={}), pase(periodista="CLMerlo hoy")]
        self.assertEqual(elegidos(malos), [])

    def test_sin_prensa_abre_con_segun(self):
        solo = pase(prensa=False)
        self.assertEqual(elegidos([solo]), ["zalazar"])
        for estado in pases.CARAS:
            texto, placa = pases.armar({**solo, "estado": estado})
            self.assertTrue(texto.startswith("Según @CLMerlo, "))
            self.assertEqual(placa["bajada"], "Según @CLMerlo")

    def test_a_mano_no_se_repite(self):
        p = pase(estado="HECHO")
        p["id"] = "renzo-giampaoli--platense"
        self.assertEqual(pases.elegir([p], AHORA, hechos=lambda c: False), [])

    def test_origen_desconocido(self):
        self.assertEqual(elegidos([pase(origen=None)]), ["zalazar"])
        self.assertEqual(pases.armar(pase(origen=None))[0],
                         "Maximiliano Zalazar está cerca de Atlético Tucumán. Todavía falta la firma. Lo contó @CLMerlo.\n\n#MercadoDePases")

    def test_renovacion_o_salida_no_se_cuenta_como_pase(self):
        self.assertEqual(elegidos([pase(tipo="renueva"), pase(tipo="se_va", destino=None)]), [])

    def test_viejo_no_sale(self):
        self.assertEqual(elegidos([pase(at=(AHORA - timedelta(hours=13)).isoformat())]), [])

    def test_no_repite_salvo_que_se_concrete(self):
        ya = ["gol-pase-zalazar-AVANZADO"]
        self.assertEqual(elegidos([pase()], ya), [])
        self.assertEqual(elegidos([pase(estado="HECHO")], ya), ["zalazar"])
        self.assertEqual(elegidos([pase(estado="HECHO")], ya + ["gol-pase-zalazar-HECHO"]), [])

    def test_boca_primero_y_cupo(self):
        otro = {"id": "x", "origen": {"id": "union", "nombre": "Unión"}, "destino": {"id": "lanus", "nombre": "Lanús"}}
        self.assertEqual(elegidos([pase(**otro), pase()], cupo=1), ["zalazar"])


if __name__ == "__main__":
    unittest.main()
