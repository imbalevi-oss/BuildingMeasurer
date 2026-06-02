package com.example.buildingmeasurer

import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.ExpandableListView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.example.buildingmeasurer.adapter.MeasurementsExpandableAdapter
import com.example.buildingmeasurer.data.ApiClient
import com.example.buildingmeasurer.data.ApiService
import com.example.buildingmeasurer.data.CreateMeasurementRequest
import com.example.buildingmeasurer.data.RoomDto
import com.example.buildingmeasurer.databinding.ActivityMeasurementsBinding
import com.google.android.material.textfield.TextInputEditText
import kotlinx.coroutines.launch

class MeasurementsActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMeasurementsBinding
    private lateinit var apiService: ApiService
    private var projectId: Int = -1
    private var roomId: Int = -1
    private var currentRoom: RoomDto? = null
    private lateinit var adapter: MeasurementsExpandableAdapter

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMeasurementsBinding.inflate(layoutInflater)
        setContentView(binding.root)

        apiService = ApiClient.apiService
        projectId = intent.getIntExtra("project_id", -1)
        roomId = intent.getIntExtra("room_id", -1)

        if (projectId == -1 || roomId == -1) {
            Toast.makeText(this, "Ошибка: не указан проект или помещение", Toast.LENGTH_SHORT).show()
            finish()
            return
        }

        setupToolbar()
        loadRoomData()
    }

    override fun onResume() {
        super.onResume()
        loadRoomData()
    }

    private fun setupToolbar() {
        binding.toolbar.setNavigationOnClickListener {
            finish()
        }
    }

    private fun loadRoomData() {
        lifecycleScope.launch {
            try {
                showLoading(true)
                Log.d("MeasurementsActivity", "Загрузка комнаты ID: $roomId, проект ID: $projectId")

                val response = apiService.getProject(projectId)

                if (response.isSuccessful && response.body()?.success == true) {
                    val project = response.body()?.data
                    currentRoom = project?.rooms?.find { it.id == roomId }

                    if (currentRoom != null) {
                        binding.toolbar.title = currentRoom?.name ?: "Помещение"
                        setupExpandableListView()
                        updateTotalArea()
                        showContent(true)
                    } else {
                        showError("Помещение не найдено")
                    }
                } else {
                    val errorMsg = response.body()?.message ?: "Ошибка загрузки данных"
                    showError(errorMsg)
                }
            } catch (e: Exception) {
                Log.e("MeasurementsActivity", "Ошибка загрузки: ${e.message}", e)
                showError("Ошибка подключения к серверу: ${e.message}")
            } finally {
                showLoading(false)
            }
        }
    }

    private fun setupExpandableListView() {
        if (currentRoom == null) return

        adapter = MeasurementsExpandableAdapter(
            room = currentRoom!!,
            onAddMeasurement = { category ->
                showAddMeasurementDialog(category)
            },
            onDeleteMeasurement = { category, measurementId ->
                showDeleteMeasurementDialog(category, measurementId)
            }
        )

        binding.expandableListView.setAdapter(adapter)

        // Раскрываем все группы при загрузке
        for (i in 0 until adapter.groupCount) {
            binding.expandableListView.expandGroup(i)
        }

        // Обработка клика по группе (раскрыть/свернуть)
        binding.expandableListView.setOnGroupClickListener { _, _, groupPosition, _ ->
            if (binding.expandableListView.isGroupExpanded(groupPosition)) {
                binding.expandableListView.collapseGroup(groupPosition)
            } else {
                binding.expandableListView.expandGroup(groupPosition)
            }
            true
        }
    }

    private fun showAddMeasurementDialog(category: String) {
        val dialogView = layoutInflater.inflate(R.layout.dialog_add_measurement, null)
        val editTextMaterial = dialogView.findViewById<TextInputEditText>(R.id.editTextMaterial)
        val editTextArea = dialogView.findViewById<TextInputEditText>(R.id.editTextArea)

        AlertDialog.Builder(this)
            .setTitle("Добавить замер - $category")
            .setView(dialogView)
            .setPositiveButton("Добавить") { _, _ ->
                val material = editTextMaterial.text.toString().trim()
                val areaStr = editTextArea.text.toString().trim()

                if (material.isEmpty()) {
                    Toast.makeText(this, "Введите наименование материала", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }

                val area = areaStr.toDoubleOrNull()
                if (area == null || area <= 0) {
                    Toast.makeText(this, "Введите корректную площадь (число больше 0)", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }

                addMeasurement(category, material, area)
            }
            .setNegativeButton("Отмена", null)
            .show()
    }

    private fun addMeasurement(category: String, material: String, area: Double) {
        lifecycleScope.launch {
            try {
                showLoading(true)
                Log.d("MeasurementsActivity", "Добавление замера: category=$category, material=$material, area=$area")

                val response = apiService.addMeasurement(roomId, category, CreateMeasurementRequest(material, area))

                if (response.isSuccessful && response.body()?.success == true) {
                    Toast.makeText(this@MeasurementsActivity, "Замер добавлен", Toast.LENGTH_SHORT).show()
                    loadRoomData() // Перезагружаем данные
                } else {
                    val errorMsg = response.body()?.message ?: "Ошибка добавления замера"
                    Toast.makeText(this@MeasurementsActivity, errorMsg, Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                Log.e("MeasurementsActivity", "Ошибка добавления: ${e.message}", e)
                Toast.makeText(this@MeasurementsActivity, "Ошибка: ${e.message}", Toast.LENGTH_SHORT).show()
            } finally {
                showLoading(false)
            }
        }
    }

    private fun showDeleteMeasurementDialog(category: String, measurementId: Int) {
        AlertDialog.Builder(this)
            .setTitle("Удалить замер")
            .setMessage("Вы уверены, что хотите удалить этот замер?")
            .setPositiveButton("Удалить") { _, _ ->
                deleteMeasurement(category, measurementId)
            }
            .setNegativeButton("Отмена", null)
            .show()
    }

    private fun deleteMeasurement(category: String, measurementId: Int) {
        lifecycleScope.launch {
            try {
                showLoading(true)
                Log.d("MeasurementsActivity", "Удаление замера: category=$category, measurementId=$measurementId")

                val response = apiService.deleteMeasurement(roomId, category, measurementId)

                if (response.isSuccessful && response.body()?.success == true) {
                    Toast.makeText(this@MeasurementsActivity, "Замер удален", Toast.LENGTH_SHORT).show()
                    loadRoomData() // Перезагружаем данные
                } else {
                    val errorMsg = response.body()?.message ?: "Ошибка удаления замера"
                    Toast.makeText(this@MeasurementsActivity, errorMsg, Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                Log.e("MeasurementsActivity", "Ошибка удаления: ${e.message}", e)
                Toast.makeText(this@MeasurementsActivity, "Ошибка: ${e.message}", Toast.LENGTH_SHORT).show()
            } finally {
                showLoading(false)
            }
        }
    }

    private fun updateTotalArea() {
        var totalArea = 0.0
        currentRoom?.measurements?.values?.forEach { measurements ->
            totalArea += measurements.sumOf { it.area }
        }
        binding.textTotalArea.text = String.format("Общая площадь: %.2f м²", totalArea)
    }

    private fun showLoading(show: Boolean) {
        if (show) {
            binding.textEmptyMeasurements.visibility = View.GONE
            binding.expandableListView.visibility = View.GONE
            // Можно добавить ProgressBar, если есть
        }
    }

    private fun showContent(show: Boolean) {
        if (show) {
            val hasMeasurements = currentRoom?.measurements?.values?.any { it.isNotEmpty() } == true
            if (hasMeasurements) {
                binding.expandableListView.visibility = View.VISIBLE
                binding.textEmptyMeasurements.visibility = View.GONE
            } else {
                binding.expandableListView.visibility = View.GONE
                binding.textEmptyMeasurements.visibility = View.VISIBLE
                binding.textEmptyMeasurements.text = "Нет замеров\nНажмите + чтобы добавить"
            }
        } else {
            binding.expandableListView.visibility = View.GONE
        }
    }

    private fun showError(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
        binding.textEmptyMeasurements.visibility = View.VISIBLE
        binding.textEmptyMeasurements.text = message
        binding.expandableListView.visibility = View.GONE
    }
}