import { useNavigate } from "react-router-dom";

function AdminDashboard() {
  const navigate = useNavigate();

  const cards = [
    { title: "Total Linen", value: 2500 },
    { title: "Available", value: 1800 },
    { title: "In Laundry", value: 500 },
    { title: "Pending Requests", value: 45 },
  ];

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      {/* Sidebar */}
      <div
        style={{
          width: "250px",
          background: "#1e293b",
          color: "white",
          padding: "20px",
        }}
      >
        <h2>Linen Admin</h2>

        <ul style={{ listStyle: "none", marginTop: "20px" }}>
          <li style={{ padding: "10px 0" }}>Dashboard</li>
          <li style={{ padding: "10px 0" }}>Inventory</li>
          <li style={{ padding: "10px 0" }}>Laundry</li>
          <li style={{ padding: "10px 0" }}>Requests</li>
          <li style={{ padding: "10px 0" }}>Reports</li>

          <li
            style={{
              padding: "10px 0",
              color: "red",
              cursor: "pointer",
            }}
            onClick={() => navigate("/")}
          >
            Logout
          </li>
        </ul>
      </div>

      {/* Content */}
      <div
        style={{
          flex: 1,
          background: "#f5f7fa",
          padding: "20px",
        }}
      >
        <h1>Admin Dashboard</h1>

        {/* Cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4,1fr)",
            gap: "20px",
            marginTop: "20px",
          }}
        >
          {cards.map((card, index) => (
            <div
              key={index}
              style={{
                background: "white",
                padding: "20px",
                borderRadius: "10px",
                boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
              }}
            >
              <h3>{card.title}</h3>
              <h2>{card.value}</h2>
            </div>
          ))}
        </div>

        {/* Inventory Table */}
        <div
          style={{
            background: "white",
            marginTop: "30px",
            padding: "20px",
            borderRadius: "10px",
          }}
        >
          <h2>Inventory Overview</h2>

          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              marginTop: "15px",
            }}
          >
            <thead>
              <tr>
                <th>Item</th>
                <th>Total</th>
                <th>Available</th>
                <th>Dirty</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td>Bedsheets</td>
                <td>500</td>
                <td>450</td>
                <td>50</td>
              </tr>

              <tr>
                <td>Blankets</td>
                <td>300</td>
                <td>250</td>
                <td>50</td>
              </tr>

              <tr>
                <td>Pillow Covers</td>
                <td>700</td>
                <td>650</td>
                <td>50</td>
              </tr>

              <tr>
                <td>Towels</td>
                <td>1000</td>
                <td>900</td>
                <td>100</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;