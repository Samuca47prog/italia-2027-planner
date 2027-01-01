"""Offline regression suite. Run with python -m unittest discover -s tests."""

import os
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / "index.html").as_uri()


class Planner(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.errors = []
        self.page = self.browser.new_page()
        self.page.set_default_timeout(3500)
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("dialog", lambda d: d.accept())
        # Never load deployment credentials, providers, live data or third-party scripts.
        def intercept(route):
            if route.request.url.split("#")[0].split("?")[0] in {URL, *(ROOT.joinpath(f).as_uri() for f in ("decisions.js","decisions.css"))}:
                route.continue_()
            else:
                route.abort()
        self.page.route("**/*", intercept)
        self.page.goto(URL)
        self.js = self.page.evaluate
        self.find = self.page.locator

    def tearDown(self):
        self.page.close()
        self.assertEqual(self.errors, [])

    def test_arrival_schedule(self):
        stops = [["a9","11:15"],["a8","11:50"],["vp08","13:00"],["a2","14:55"],["x03","15:40"]]
        self.assertEqual(self.js("dailyVisits(ARRIVAL_DATE).map(x=>[x.a.id,x.time])"), stops)
        self.assertEqual(self.js("visitWarnings(dailyVisits(ARRIVAL_DATE))"), [])
        self.assertEqual(self.js("buildLogisticsPlan().days[0].blocks.flatMap(b=>b.planned.flatMap(g=>g.ids))"),
                         [s[0] for s in stops])
        self.assertTrue(self.js("dailyVisits(hotelDate(12)).some(x=>x.a.id==='a1')"))
        self.page.click("#arrivalOverview [data-open=logistica]")
        text = self.find("#logisticsDetail").inner_text()
        for word in ["Piazza di Spagna", "Pincio", "Trevi", "Almoço", "Navona", "Campo de", "16:30"]:
            self.assertIn(word, text)
        self.js("visitSet('a2','planTime','13:50')")
        self.assertTrue(self.js("visitWarnings(dailyVisits(ARRIVAL_DATE)).some(w=>w.includes('almoço'))"))

    def test_arrival_changes_propagate(self):
        self.page.click("#arrivalOverview [data-open=passeios]")
        self.assertEqual(self.find("#visitDay").input_value(), "2027-02-08")
        self.assertTrue(self.find("#visit-a2").is_visible())
        self.js("visitSet('a2','planDate',hotelDate(12));showTab('mapa')")
        self.assertNotIn("Navona", self.find("#arrivalMap").inner_text())
        self.assertNotIn("Pantheon", self.find("#arrivalMap a").get_attribute("href"))
        self.assertFalse(self.js("activeRouteEntries(ARRIVAL_DATE).some(x=>x.title.includes('Navona'))"))
        self.assertTrue(self.js("activeRouteEntries(hotelDate(12)).some(x=>x.visitId==='a2')"))
        self.assertFalse(self.js("buildLogisticsPlan().days[0].blocks.some(b=>b.planned.some(g=>g.ids.includes('a2')))"))
        self.js("state.routePlans.italia_completa.items[0].notes='Nota pessoal';save()")
        self.page.reload()
        self.assertTrue(self.js("activeRouteEntries(ARRIVAL_DATE).some(x=>x.notes==='Nota pessoal')"))
        self.assertFalse(self.js("activeRouteEntries(ARRIVAL_DATE).some(x=>x.title==='Trevi e Escadaria Espanhola')"))

    def test_arrival_budget(self):
        self.page.click("#arrivalOverview [data-open=previsao]")
        self.assertEqual(self.js("filteredDailyPlans().map(d=>[d.date,d.food,d.transport,d.hotel,d.total])"),
                         [["2027-02-08",40,6,0,46]])
        self.js("resetDailyBudgetFilters()")
        self.assertEqual(self.js("filteredDailyPlans().length"),11)
        self.assertEqual(self.js("allDailyPlans().filter(d=>d.hotel>0).length"),9)
        self.assertEqual(self.js("roundCents(sum(allDailyPlans().map(d=>d.total)))"),self.js("estimate()"))
        self.js("state.dailyOverrides[ARRIVAL_DATE]={food:31,transport:10}")
        self.assertEqual(self.js("allDailyPlans()[0].total"),41)
        self.assertEqual(self.js("TRANSPORT_URBAN.find(t=>t.date===8).target"),10)
        self.assertEqual(self.js("roundCents(sum(allDailyPlans().map(d=>d.total)))"),self.js("estimate()"))
        total=self.js("transportResearchBudget().total")
        self.js("state.expenses.push({id:'trem-fco-in-8',amount:28,date:ARRIVAL_DATE,category:'transport'})")
        self.assertAlmostEqual(self.js("transportResearchBudget().total"),total+28)
        self.js("newExpenseFor(ARRIVAL_DATE)")
        self.assertEqual(self.find("#expenseDate").input_value(),"2027-02-08")
        self.assertEqual(self.find("#expenseCategory").input_value(),"food")

    def test_navigation(self):
        tabs = self.js("Array.from(document.querySelectorAll('.nav .tab'),el=>el.dataset.tab)")
        self.assertEqual(len(tabs),14)
        for width in [1366,390,360]:
            self.page.set_viewport_size({"width":width,"height":840})
            for tab in tabs:
                self.js("tab=>showTab(tab)",tab)
                self.assertTrue(self.find("#"+tab).is_visible())
                self.assertLessEqual(self.js("document.body.scrollWidth"),width,tab)
        self.page.select_option("#tripMenu","tarefas")
        self.page.reload()
        self.assertTrue(self.find("#tarefas").is_visible())
        self.page.go_back()
        self.assertTrue(self.find("#cambio").is_visible())

    def test_guide_plan_route_and_cost(self):
        old=self.js("visitPending().total")
        self.page.click('.nav [data-tab=atracoes]')
        self.page.fill('#attractionSearch','Coliseu')
        check=self.find("input[onchange*=\"toggleAttraction('a4'\"]")
        self.assertTrue(check.is_checked())
        check.uncheck()
        self.assertEqual(self.js("visitPending().total"),round(old-48,2))
        self.assertFalse(self.js("dailyVisits(hotelDate(12)).some(x=>x.a.id==='a4')"))
        check.check()
        self.page.select_option('#day-a4','2027-02-13')
        self.page.click('#atracoes [data-key=a4]')
        self.assertEqual(self.find('#visit-a4 input[type=date]').input_value(),'2027-02-13')
        self.js("visitSet('a4','planTime','11:20');visitSet('a4','planPrice','79')")
        self.js("showTab('roteiro')")
        self.assertIn('11:20',self.find('#routeDays [data-key=a4]').inner_text())
        self.js("openDecision('logistica','13')")
        self.assertIn('11:20',self.find('#logisticsDetail [data-key=a4]').inner_text())
        self.assertEqual(self.js("visitPending().total"),round(old+31,2))
        self.assertEqual(self.js("remainingProjection('tickets')"),round(old+31,2))
        self.js("showTab('previsao')")
        self.assertTrue(self.find('#dailyBudgetRows [data-key="2027-02-13"]').is_visible())
        self.js("showTab('atracoes')")
        self.assertEqual(self.find('#day-a4').input_value(),'2027-02-13')

    def test_booking_brl_and_reversal(self):
        self.page.click('#decisions [data-key=a4]')
        self.find('#visit-a4 .booking-tools button').first.click()
        self.page.fill('dialog [name=amount]','310')
        self.page.select_option('dialog [name=currency]','BRL')
        self.page.click('dialog button[type=submit]')
        self.js("setExchangeRate(7);save();save()")
        self.page.reload()
        self.assertEqual(self.js("spent('tickets',hotelDate(12))"),50)
        self.assertEqual(self.js("state.expenses.length"),1)
        self.assertTrue(self.js("taskDone('coliseu')"))
        self.js("showTab('tarefas')")
        self.assertTrue(self.find('#todo-coliseu input[type=checkbox]').is_checked())
        self.page.click('#todo-coliseu [data-open=passeios]')
        self.find('#visit-a4').get_by_text('Desconfirmar',exact=True).click()
        self.assertFalse(self.js("taskDone('coliseu')"))
        self.assertEqual(self.js("spent('tickets')"),0)
        self.assertTrue(self.js("visitEntry(logAttraction('a4')).selected"))

    def test_round_trip(self):
        self.js("""for(const key of ['pisa-out-17','pisa-back-17']){
          updateTransportTicket(key,'price','20');updateTransportTicket(key,'status','bought');
        }""")
        self.assertTrue(self.js("taskDone('train-pisa')"))
        self.assertTrue(self.js("travelTodos().find(t=>t.id==='trens-pisa').done"))
        self.assertEqual(self.js("activeRouteEntries(hotelDate(17)).filter(x=>x.fixed).length"),2)
        self.assertEqual(self.js("spent('transport')"),40)
        self.js("updateTransportTicket('pisa-back-17','status','planned')")
        self.page.reload()
        self.assertFalse(self.js("taskDone('train-pisa')"))
        self.assertFalse(self.js("travelTodos().find(t=>t.id==='trens-pisa').done"))
        self.assertEqual(self.js("spent('transport')"),20)
        self.js("updateTransportTicket('pisa-out-17','out','09:30');updateTransportTicket('pisa-out-17','arrive','10:30')")
        self.assertTrue(self.js("scheduleConflicts(visitPending().selected).flat().some(x=>x.id==='pisa-out')"))

    def test_hotel(self):
        self.js("""showTab('reservas');state.hotelCandidates.push({id:'test',name:'Teste',stay:'hotel-roma-1',start:12,end:15,
          status:'selected',price:1860,currency:'BRL',taxEUR:0,url:'https://example.org'});save();renderAll();""")
        self.find('#stay-hotel-roma-1 input[type=checkbox]').check()
        self.find('#stay-hotel-roma-1 button').first.click()
        self.page.fill('dialog [name=amount]','620')
        self.page.click('dialog button[type=submit]')
        self.assertEqual(self.js("spent('hotel')"),100)
        self.assertEqual(self.js("hotelRemaining()"),1115) # €200 unpaid plus the two remaining stays
        self.assertTrue(self.js("taskDone('hotel-roma-1')"))
        self.js("setHotelBooked(0,false)")
        self.assertFalse(self.js("taskDone('hotel-roma-1')"))
        self.assertEqual(self.js("spent('hotel')"),100)

    def test_nested_conflicts_and_course_switch(self):
        self.assertEqual(self.js("scheduleConflicts(visitPending().selected).filter(p=>p.some(x=>x.id==='boClassic')).length"),3)
        self.js("toggleAttraction('boExpress',true)")
        self.assertEqual(self.js("visitPending().selected.filter(x=>courses.includes(x.a.id)).map(x=>x.a.id)"),['boExpress'])
        self.js("openDecision('passeios','boExpress');confirmAttraction('boExpress')")
        self.page.fill("dialog [name=amount]","")
        self.page.click("dialog button[type=submit]")
        self.js("visitApply('R')")
        self.assertEqual(self.js("visitPending().selected.filter(x=>courses.includes(x.a.id)).map(x=>x.a.id)"),['boExpress'])
        self.assertEqual(self.js("spent('tickets')"),0)
        self.assertEqual(self.js("visitScenario('R').amount"),self.js("visitPending().total"))

    def test_storage_and_merge(self):
        self.js("""state.customAttractions=[{id:'custom-attraction-test',name:'Teste',city:'Roma',date:hotelDate(12)}];
          reconcileBookings();updateVisit('custom-attraction-test',{planStatus:'selected',planTime:'',planPrice:49});
          visitSet('a4','planStatus','excluded');save()""")
        self.page.reload()
        self.assertEqual(self.js("attractionReview('custom-attraction-test').planPrice"),49)
        self.assertEqual(self.js("attractionReview('custom-attraction-test').planTime"),'')
        self.assertTrue(self.js("cloudMeaningful({attractionReviews:{a4:{planStatus:'excluded'}}})"))
        self.assertTrue(self.js("sameBudgetStateAfterMigration(state,JSON.parse(localStorage.getItem(LS)))"))
        self.js("""const old=cloudSafePayload();old.attractionReviews.a4={planStatus:'selected',planStatusAt:'2020'};
          old.transportTickets['pisa-out-17']={status:'bought',price:24,updatedAt:'2021'};
          old.expenses.push({id:'trem-pisa-out-17',category:'transport',name:'Teste',date:hotelDate(17),amount:24});
          updateTransportTicket('pisa-out-17','status','planned');
          cloudLoadIntoState(cloudMergeStates(state,old))""")
        self.assertFalse(self.js("visitEntry(logAttraction('a4')).selected"))
        self.assertEqual(self.js("spent('transport')"),0)

    def test_manual_task(self):
        self.js("showTab('tarefas')")
        self.page.fill('#todoForm [name=title]','Teste local')
        self.page.click('#todoForm button')
        self.js("showTab('visao')")
        self.assertIn("28",self.find("#decisions [data-open=tarefas]").inner_text())
        self.page.click("#decisions [data-open=tarefas]")
        self.find('[id^=todo-custom] input[type=checkbox]').click()
        self.page.reload()
        self.assertTrue(self.js("travelTodos().find(x=>x.title==='Teste local').done"))

    def test_cloud_conflict_keeps_local_edits(self):
        self.js("""window.remoteCopy=cloudSafePayload();
            cloudClient={from(){return {
              select(){return this},eq(){return this},update(){this.writing=true;return this},
              async maybeSingle(){return this.writing?{data:null}:{data:{payload:remoteCopy,updated_at:'2027-01-02'}}}
            }}};
            cloudUser={id:'test'};cloudReady=true;cloudVersion='2027-01-01';
            visitSet('a4','planPrice','81');clearTimeout(cloudTimer)""")
        self.assertFalse(self.js("cloudWrite()"))
        self.assertTrue(self.find('#cloudDecision').is_visible())
        self.assertFalse(self.js("cloudReady"))
        self.assertEqual(self.js("JSON.parse(localStorage.getItem(LS)).attractionReviews.a4.planPrice"),81)
        self.assertEqual(self.js("JSON.parse(localStorage.getItem(LS+'-cloud-conflict-backup')).local.attractionReviews.a4.planPrice"),81)

    def test_backup_custom_and_currency(self):
        self.js("""state.customAttractions=[{id:'custom-attraction-trip',name:'Teste',city:'Roma',date:hotelDate(12)}];
          reconcileBookings();updateVisit('custom-attraction-trip',{planStatus:'selected',planTime:'10:10',planPrice:33});
          state.currencyPlan={purchases:[{id:'p1',type:'wallet',euros:100,brl:600,date:'2026-12-01'}]};
          save();showTab('financeiro')""")
        with self.page.expect_download() as download:
            self.js("exportData()")
        path=download.value.path()
        self.js("state.currencyPlan={};state.attractionReviews={};state.customAttractions=[];save()")
        self.page.set_input_files("#importFile",path)
        self.page.wait_for_function("attractionReview('custom-attraction-trip').planPrice===33")
        self.page.reload()
        self.assertEqual(self.js("fxPurchaseTotals(fxPlan()).wallet"),100)
        self.assertEqual(self.js("attractionReview('custom-attraction-trip').planTime"),"10:10")

    def test_scenario_preserves_dates_and_edits(self):
        self.js("""setHotelBoundary(1,14);showTab('financeiro');applyBudgetScenario()""")
        self.assertEqual(self.js("state.lodgingPlan.bounds[1]"),14)
        self.js("""showTab('roteiro');editRouteActivity('italia-completa-1');
            document.getElementById('routeDate').value=hotelDate(16);
            document.getElementById('routeActivityForm').requestSubmit()""")
        self.page.reload()
        self.assertTrue(self.js("activeRouteEntries(hotelDate(16)).some(x=>x.id==='italia-completa-1'&&!x.idea)"))
