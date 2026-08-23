import { type FormEvent, useState } from "react";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";

export default function Dashboard() {
  const [form, setForm] = useState({ itemType: 'BEDSHEET', quantity: 1, roomNo: '', priority: 'Normal', location: 'Pediatrics', desiredDate: '', notes: '' });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    alert('Request submitted');
  };

  return (
    <div>
      <Header
        title="Dashboard"
        userName="Sarah Jenkins"
        userRole="Linen Manager"
      />

      <div className="flex">
        <Sidebar />

        <main className="flex-1 p-8">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h1 className="text-2xl font-bold text-blue-700">Linen Management System</h1>
              <p className="text-gray-500">Logged in as Sarah Jenkins | Role: Linen Manager</p>
            </div>

            <div className="flex gap-2">
              <button className="rounded-lg bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700">Raise New Request</button>
            </div>
          </div>

          <h2 className="mt-6 mb-4 font-semibold">CURRENTLY IN USE</h2>

          <div className="bg-white rounded shadow overflow-auto mb-8">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">RFID</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Size</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Wash</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                <tr>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">BEDSHEET</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">Premium Cotton Bedsheet</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">RFID-BS-40192</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Twin XL</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">14 washes</td>
                </tr>
                <tr>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">PILLOWCASE</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">Hygienic Blue Pillowcase</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">RFID-PC-10294</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">Standard</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">8 washes</td>
                </tr>
              </tbody>
            </table>
          </div>

          <section>
            <h2 className="text-2xl font-semibold mb-4">Raise New Request</h2>
            <form onSubmit={submit} className="user-raise-request-form space-y-4 max-w-md">
              <div>
                <label className="block text-sm text-gray-600">Item Type</label>
                <select value={form.itemType} onChange={(e) => setForm({ ...form, itemType: e.target.value })} className="w-full border rounded px-3 py-2">
                  <option>BEDSHEET</option>
                  <option>PILLOWCASE</option>
                  <option>TOWEL</option>
                  <option>GOWN</option>
                  <option>OTHER</option>
                </select>
              </div>

              <div>
                <label className="block text-sm text-gray-600">Quantity</label>
                <input type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} className="w-full border rounded px-3 py-2" />
              </div>

              <div>
                <label className="block text-sm text-gray-600">Room No.</label>
                <input
                  required
                  value={form.roomNo}
                  onChange={(e) => setForm({ ...form, roomNo: e.target.value })}
                  placeholder="e.g. 203"
                  className="w-full border rounded px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-600">Priority</label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full border rounded px-3 py-2">
                  <option>Low</option>
                  <option>Normal</option>
                  <option>High</option>
                  <option>Urgent</option>
                </select>
              </div>

              <div>
                <label className="block text-sm text-gray-600">Location / Department</label>
                <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full border rounded px-3 py-2" />
              </div>

              <div>
                <label className="block text-sm text-gray-600">Desired Date</label>
                <input type="date" value={form.desiredDate} onChange={(e) => setForm({ ...form, desiredDate: e.target.value })} className="w-full border rounded px-3 py-2" />
              </div>

              <div>
                <label className="block text-sm text-gray-600">Notes</label>
                <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full border rounded px-3 py-2" rows={4} />
              </div>

              <div>
                <button type="submit" className="px-4 py-2 bg-teal-600 text-white rounded">Submit Request</button>
              </div>
            </form>
          </section>

        </main>
      </div>
    </div>
  );
}
