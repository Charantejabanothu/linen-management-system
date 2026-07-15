type LinenCardProps = {
  type: string;
  name: string;
  rfid: string;
  size: string;
  wash: string;
};

export default function LinenCard({ type, name, rfid, size, wash }: LinenCardProps) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm hover:-translate-y-1 transition-transform">
      <div className="flex justify-between items-center mb-4">
        <span className="bg-gray-100 px-3 py-1 rounded-md text-xs font-semibold text-gray-600">
          {type}
        </span>
        <span className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-xs font-semibold">
          Assigned
        </span>
      </div>
      <h2 className="text-xl font-bold text-gray-900">{name}</h2>
      <p className="text-sm text-gray-400 mt-1">RFID: {rfid}</p>
      <div className="border-t mt-4 pt-4 flex justify-between text-sm">
        <div>
          <p className="text-gray-400">Size / Spec</p>
          <b className="text-gray-800">{size}</b>
        </div>
        <div>
          <p className="text-gray-400">Wash Cycles</p>
          <b className="text-gray-800">{wash}</b>
        </div>
      </div>
      <div className="mt-5 flex gap-3">
        <button className="flex-1 border border-gray-300 rounded-lg px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50">
          ↩ Return Linen
        </button>
        <button className="flex-1 border border-red-200 rounded-lg px-4 py-2 text-sm font-medium text-red-500 hover:bg-red-50">
          ⚠ Report Issue
        </button>
      </div>
    </div>
  );
}