import Header from "../components/Header.tsx";
import Sidebar from "../components/Sidebar.tsx";
import LinenCard from "../components/LinenCard.tsx";

export default function Dashboard() {
  return (
    <div>
      <Header />

      <div className="flex">
        <Sidebar />

        <main className="flex-1 p-8">
          <div className="flex justify-between">
            <div>
              <h1 className="text-2xl font-bold">Clinical Staff Dashboard</h1>
              <p className="text-gray-500">linen count board</p>
            </div>

            <div className="flex gap-2">
              <button className="bg-white border px-5 py-2 rounded-lg">
                My Assigned Linens (2)
              </button>

              <button className="border px-5 py-2 rounded-lg">Raise New Request</button>
            </div>
          </div>

          <h2 className="mt-10 mb-5 font-semibold">CURRENTLY IN USE</h2>

          <div className="grid grid-cols-2 gap-6">
            <LinenCard
              type="BEDSHEET"
              name="Premium Cotton Bedsheet"
              rfid="RFID-BS-40192"
              size="Twin XL"
              wash="14 washes"
            />

            <LinenCard
              type="PILLLOWCASE"
              name="Hygienic Blue Pillowcase"
              rfid="RFID-PC-10294"
              size="Standard"
              wash="8 washes"
            />
          </div>
        </main>
      </div>
    </div>
  );
}

